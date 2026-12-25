'use strict';
// The archive gate in OpenCode's prompt hook, run from a staged package against a fake host context and
// a temporary repository. The hook changes the event in place, as OpenCode reads it back.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {execFileSync} = require('child_process');
const {pathToFileURL} = require('url');
const {stage} = require('./helpers/stage.js');

const SKILL = 'openspec-archive-change';

let dir;
let registerPromptGate;
test.before(() => {
  dir = stage();
  ({registerPromptGate} = require(path.join(dir, 'lib', 'prompt-gate.js')));
});
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));

const git = (cwd, ...args) => execFileSync('git', args, {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});

const tasks = (done) => `## 1. A\nStory: a\nPaths: src/**\n\n- [${done ? 'x' : ' '}] 1.1 x\n`;

// A repository with the given changes: name to "are its tasks ticked".
function repository(t, changes = {unfinished: false, finished: true}) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-prompt-'));
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  git(repo, 'init', '-q');
  for (const [change, done] of Object.entries(changes)) {
    const folder = path.join(repo, 'openspec', 'changes', change);
    fs.mkdirSync(folder, {recursive: true});
    fs.writeFileSync(path.join(folder, 'tasks.md'), tasks(done));
  }
  git(repo, 'add', '-A');
  git(repo, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '--allow-empty', '-m', 'init');
  return repo;
}

async function host(directory) {
  const hooks = new Map();
  const reads = [];
  const ctx = {
    session: {
      hook: async (name, run) => hooks.set(name, run),
      get: async ({sessionID}) => {
        reads.push(sessionID);
        return {id: sessionID, location: {directory}};
      },
    },
  };
  await registerPromptGate(ctx);
  return {
    ctx,
    reads,
    // Sends one prompt through the hook and returns the event as the session would admit it.
    submit: async (prompt, metadata) => {
      const event = {sessionID: 'ses_user', prompt: structuredClone(prompt), metadata, delivery: 'steer'};
      await hooks.get('prompt')(event);
      return event;
    },
  };
}

// OpenSpec's archive command for OpenCode, as the hook receives it: shortened, without the frontmatter.
const expanded = (args) => [
  'Archive a completed change in the experimental workflow.',
  '',
  '**Input**: Optionally specify a change name after `/opsx:archive` (e.g., `/opsx:archive add-auth`).',
  `**Provided arguments**: ${args}`,
  '',
  '**Steps**',
].join('\n');

function assertBlocked(event, reason) {
  assert.match(event.prompt.text, /^Bobbin's archive-gate blocked an OpenSpec archive request\. Do not archive any change/);
  assert.match(event.prompt.text, reason);
  assert.doesNotMatch(event.prompt.text, /^\/|\*\*Steps\*\*/m);
  assert.deepEqual(event.metadata.bobbin, {gate: 'archive-gate', blocked: true});
}

const UNTICKED = /story unfinished\.a has unticked tasks/;

test('@add-opencode-support a blocked archive prompt becomes an instruction with the reasons', async (t) => {
  const session = await host(repository(t));
  assertBlocked(await session.submit({text: `/${SKILL} unfinished`}), UNTICKED);
});

test('@add-opencode-support every archive name gets the same outcome', async (t) => {
  const session = await host(repository(t));
  const names = [`/${SKILL}`, '/opsx/archive', '/opsx:archive', '/opsx-archive'];
  for (const name of names) assertBlocked(await session.submit({text: `${name} unfinished`}), UNTICKED);
});

test('@add-opencode-support an expanded archive command is gated by its arguments', async (t) => {
  const session = await host(repository(t));
  assertBlocked(await session.submit({text: expanded('unfinished')}), UNTICKED);
  assertBlocked(await session.submit({text: expanded('')}), /several changes are active:[\s\S]*\/opsx-archive <change>/);

  const prompt = {text: expanded('finished')};
  const allowed = await session.submit(prompt);
  assert.deepEqual(allowed.prompt, prompt);
  assert.equal(allowed.metadata, undefined);
});

test('@add-opencode-support the message names the command the user typed', async (t) => {
  const session = await host(repository(t));
  const event = await session.submit({text: '/opsx/archive'});
  assertBlocked(event, /Name the change to archive: \/opsx\/archive <change>/);
});

test('@add-opencode-support a blocked prompt keeps no archive skill and no stale mention', async (t) => {
  const session = await host(repository(t));
  const mention = {start: 0, end: 5, text: 'x'};
  const event = await session.submit({
    text: `/${SKILL} unfinished`,
    skills: [{id: SKILL, mention}, {id: 'review', mention}],
    files: [{uri: 'file:///a.txt', mention}],
    agents: [{name: 'explore', mention}],
  }, {source: 'tui'});
  assertBlocked(event, UNTICKED);
  assert.deepEqual(event.prompt.skills, [{id: 'review'}]);
  assert.deepEqual(event.prompt.files, [{uri: 'file:///a.txt'}]);
  assert.deepEqual(event.prompt.agents, [{name: 'explore'}]);
  assert.equal(event.metadata.source, 'tui');
});

test('@add-opencode-support an attached archive skill is gated without an archive command', async (t) => {
  const session = await host(repository(t));
  for (const text of ['please do it for unfinished.', 'go on']) {
    const event = await session.submit({text, skills: [{id: SKILL}]});
    assertBlocked(event, text === 'go on' ? /several changes are active/ : UNTICKED);
    assert.deepEqual(event.prompt.skills, []);
  }
  const prompt = {text: 'archive finished', skills: [{id: SKILL}]};
  assert.deepEqual((await session.submit(prompt)).prompt, prompt);
});

test('@add-opencode-support an allowed archive prompt passes unchanged', async (t) => {
  const session = await host(repository(t));
  for (const name of [`/${SKILL}`, '/opsx/archive', '/opsx-archive']) {
    const prompt = {text: `${name} finished`, skills: [{id: SKILL}]};
    const event = await session.submit(prompt, {source: 'tui'});
    assert.deepEqual(event.prompt, prompt);
    assert.deepEqual(event.metadata, {source: 'tui'});
  }
});

test('@add-opencode-support other prompts pass unchanged without a session read', async (t) => {
  const session = await host(repository(t));
  for (const text of ['hello', `what does /${SKILL} do?`, '/opsx/archived unfinished', '/opsx-apply unfinished']) {
    const event = await session.submit({text, skills: [{id: 'review'}]});
    assert.deepEqual(event.prompt, {text, skills: [{id: 'review'}]});
  }
  assert.deepEqual(session.reads, []);
});

test('@add-opencode-support a Bobbin command that arrives as text gets the prompt of the command', async (t) => {
  const session = await host(repository(t));
  const files = [{uri: 'file:///a.txt', mention: {start: 0, end: 5, text: 'x'}}];
  const run = await session.submit({text: '/bobbin:run demo $& sequential\n', files});
  assert.match(run.prompt.text, /bobbin_host_check/);
  assert.ok(run.prompt.text.includes('`demo $& sequential`'));
  assert.doesNotMatch(run.prompt.text, /^\/bobbin:|\$ARGUMENTS|BOBBIN_ROOT/);
  assert.deepEqual(run.prompt.files, [{uri: 'file:///a.txt'}]);
  assert.match((await session.submit({text: '/bobbin:report demo --save'})).prompt.text, /`demo --save`[\s\S]*bobbin_host_report/);
  assert.doesNotMatch((await session.submit({text: '/bobbin:go'})).prompt.text, /\$ARGUMENTS/);

  for (const text of ['what does /bobbin:run do?', '/bobbin:unknown demo', '/bobbin:running demo', '/bobbin']) {
    assert.deepEqual((await session.submit({text})).prompt, {text});
  }
});

test('@add-opencode-support a gate error gives the same replacement', async (t) => {
  const repo = repository(t);
  const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-prompt-plain-'));
  t.after(() => fs.rmSync(plain, {recursive: true, force: true}));

  const failing = await host(repo);
  failing.ctx.session.get = async () => {
    throw new Error('session gone');
  };
  const cases = [
    [failing, 'finished', /could not check the change and blocks the archive: session gone/],
    [await host(undefined), 'finished', /the session has no directory/],
    [await host(plain), 'finished', /could not check the change/],
    [await host(repo), 'missing', /change "missing" not found/],
  ];
  for (const [session, change, reason] of cases) {
    const event = await session.submit({text: `/opsx-archive ${change}`, skills: [{id: SKILL}]});
    assertBlocked(event, reason);
    assert.deepEqual(event.prompt.skills, []);
  }
});

test('@add-opencode-support the entrypoint registers the prompt hook', async () => {
  // A stand-in for the SDK, as in registry.test.js.
  const sdk = path.join(dir, 'node_modules', '@opencode', 'plugin');
  fs.mkdirSync(sdk, {recursive: true});
  fs.writeFileSync(path.join(sdk, 'package.json'), JSON.stringify({name: '@opencode/plugin', main: 'index.js'}));
  fs.writeFileSync(path.join(sdk, 'index.js'), 'exports.Plugin = {define: (plugin) => plugin};\n');
  const entry = path.join(dir, 'index.mts');
  fs.copyFileSync(path.join(dir, 'index.ts'), entry);
  const {default: plugin} = await import(pathToFileURL(entry).href);

  const hooks = [];
  const none = async () => {
  };
  await plugin.setup({
    session: {hook: async (name) => hooks.push(name), get: none},
    command: {transform: none},
    skill: {transform: none},
    agent: {transform: none},
  });
  assert.ok(hooks.includes('prompt'));
});
