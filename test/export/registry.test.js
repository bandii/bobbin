'use strict';
// The registration of the native inventory, run from a staged package against a fake host context.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {pathToFileURL} = require('url');
const {stage} = require('./helpers/stage.js');

const COMMANDS = ['bobbin:go', 'bobbin:report', 'bobbin:run', 'bobbin:setup'];
const SKILLS = ['bobbin:bobbin-scan', 'bobbin:conductor', 'bobbin:planning'];
const WORKER = 'bobbin:bobbin-worker';

let dir;
let register;
test.before(() => {
  dir = stage();
  ({register} = require(path.join(dir, 'lib', 'registry.js')));
});
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));

// The part of the host context that registration may touch. Anything else it reaches for is undefined
// and fails the test, or is recorded in `defaults`.
function fakeHost() {
  const commands = new Map();
  const skills = new Map();
  const agents = new Map();
  const prompts = [];
  const defaults = [];
  const ctx = {
    command: {transform: async (run) => run({add: (c) => commands.set(c.name, c)})},
    skill: {transform: async (run) => run({add: (s) => skills.set(s.id, s)})},
    agent: {
      transform: async (run) => run({
        // As in OpenCode, updating an unknown agent creates it with the default rules.
        update: (id, change) => {
          const agent = agents.get(id) ?? {
            id,
            name: id,
            mode: 'primary',
            permissions: [{action: '*', resource: '*', effect: 'allow'}]
          };
          change(agent);
          agents.set(id, agent);
        },
        default: (id) => defaults.push(id),
        remove: (id) => defaults.push(id),
      }),
    },
    session: {prompt: async (input) => prompts.push(input)},
  };
  return {ctx, commands, skills, agents, prompts, defaults};
}

async function registered() {
  const host = fakeHost();
  await register(host.ctx);
  return host;
}

// The file's text below its frontmatter, as registration should deliver it.
const body = (...parts) => fs.readFileSync(path.join(dir, ...parts), 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/^---\n[\s\S]*?\n---\n/, '')
  .split('{{BOBBIN_ROOT}}').join(dir.split(path.sep).join('/'))
  .trim();

test('@add-opencode-support the commands, skills and worker are registered under their IDs', async () => {
  const {commands, skills, agents} = await registered();
  assert.deepEqual([...commands.keys()].sort(), COMMANDS);
  assert.deepEqual([...skills.keys()].sort(), SKILLS);
  assert.deepEqual([...agents.keys()], [WORKER]);
  for (const command of commands.values()) assert.ok(command.description, `${command.name} has no description`);
});

test('@add-opencode-support a skill has its full ID as name, its file and its prompt body', async () => {
  const {skills} = await registered();
  for (const id of SKILLS) {
    const folder = id.slice('bobbin:'.length);
    const skill = skills.get(id);
    assert.equal(skill.name, id);
    assert.ok(skill.description);
    assert.equal(skill.path, path.join(dir, 'skills', folder, 'SKILL.md'));
    assert.equal(skill.content, body('skills', folder, 'SKILL.md'));
    assert.doesNotMatch(skill.content, /\{\{BOBBIN_ROOT\}\}/);
  }
});

test('@add-opencode-support the worker is a subagent with its prompt and deny rules after the defaults', async () => {
  const worker = (await registered()).agents.get(WORKER);
  assert.equal(worker.mode, 'subagent');
  assert.ok(worker.description);
  assert.equal(worker.system, body('agents', 'bobbin-worker.md'));
  assert.equal(worker.model, undefined);
  assert.deepEqual(worker.permissions, [
    {action: '*', resource: '*', effect: 'allow'},
    {action: 'subagent', resource: '*', effect: 'deny'},
    {action: 'webfetch', resource: '*', effect: 'deny'},
    {action: 'websearch', resource: '*', effect: 'deny'},
  ]);
});

test('@add-opencode-support a command sends its body with the argument to the calling session', async () => {
  const {commands, prompts} = await registered();
  for (const name of COMMANDS) {
    // "$&" must arrive as typed, not as a replacement pattern.
    await commands.get(name).execute({sessionID: 'ses_1', prompt: {text: '  add $& export '}, delivery: 'queue'});
    const sent = prompts.at(-1);
    const expected = body('commands', `${name.slice('bobbin:'.length)}.md`).split('$ARGUMENTS').join('add $& export');
    assert.deepEqual(sent, {sessionID: 'ses_1', text: expected, delivery: 'queue'});
    assert.doesNotMatch(sent.text, /\{\{BOBBIN_ROOT\}\}|\$ARGUMENTS/);
  }
  assert.equal(prompts.length, COMMANDS.length);
});

test('@add-opencode-support a command keeps the attachments of the prompt', async () => {
  const {commands, prompts} = await registered();
  const files = [{uri: 'file:///notes.md'}];
  await commands.get('bobbin:go').execute({sessionID: 'ses_1', prompt: {text: 'x', files}, delivery: 'steer'});
  assert.deepEqual(prompts[0].files, files);
});

test('@add-opencode-support registration and commands leave the default agent and the session alone', async () => {
  const {ctx, commands, defaults, prompts} = fakeHost();
  // No switchAgent, switchModel or model draft exists on the fake, so a call to one of them throws.
  await register(ctx);
  await commands.get('bobbin:run').execute({sessionID: 'ses_1', prompt: {text: 'demo'}, delivery: 'queue'});
  assert.deepEqual(defaults, []);
  assert.equal('agent' in prompts[0], false);
  assert.equal('model' in prompts[0], false);
});

test('@add-opencode-support the entrypoint registers the inventory under the plugin ID bobbin', async () => {
  // A stand-in for the SDK, so no npm install is needed. Node reads a .ts file of a CommonJS package
  // as CommonJS, so the copy is an ES module by its extension.
  const sdk = path.join(dir, 'node_modules', '@opencode', 'plugin');
  fs.mkdirSync(sdk, {recursive: true});
  fs.writeFileSync(path.join(sdk, 'package.json'), JSON.stringify({name: '@opencode/plugin', main: 'index.js'}));
  fs.writeFileSync(path.join(sdk, 'index.js'), 'exports.Plugin = {define: (plugin) => plugin};\n');
  const entry = path.join(dir, 'index.mts');
  fs.copyFileSync(path.join(dir, 'index.ts'), entry);

  const {default: plugin} = await import(pathToFileURL(entry).href);
  assert.equal(plugin.id, 'bobbin');
  const host = fakeHost();
  await plugin.setup(host.ctx);
  assert.deepEqual([...host.commands.keys()].sort(), COMMANDS);
  assert.deepEqual([...host.agents.keys()], [WORKER]);
});
