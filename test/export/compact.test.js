'use strict';
// Compaction in OpenCode, run from a staged package against a fake host context.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {pathToFileURL} = require('url');
const {stage} = require('./helpers/stage.js');

const IDLE = 'experimental.idle';
const SESSION = 'ses_main';
const PAUSE = 'Safe to compact: the plan is written. Continue with /bobbin:go add-upload';

let dir;
let registerCompaction;
let KEEP;
test.before(() => {
  dir = stage();
  ({registerCompaction} = require(path.join(dir, 'lib', 'compact.js')));
  ({KEEP} = require(path.join(dir, 'generated', 'lib', 'pause.js')));
});
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));

const assistant = (text, id = 'msg_1') => ({id, type: 'assistant', content: [{type: 'text', text}]});
const user = (text) => ({id: 'msg_user', type: 'user', text});

// `hooks` holds every registration of a name, in order, as OpenCode runs them all.
function fakeHost({
                    agent = 'build', parentID, compact = async () => {
  }
                  } = {}) {
  const host = {hooks: new Map(), messages: [], compactions: []};
  host.ctx = {
    session: {
      hook: async (name, run) => {
        host.hooks.set(name, [...(host.hooks.get(name) ?? []), run]);
        return {dispose: async () => host.hooks.delete(name)};
      },
      get: async ({sessionID}) => ({id: sessionID, agent, parentID, location: {directory: dir}}),
      context: async () => host.messages,
      compact: async (input) => {
        host.compactions.push(input);
        await compact();
      },
    },
  };
  const run = async (name, event) => {
    for (const hook of host.hooks.get(name) ?? []) await hook(event);
  };
  host.idle = (background = []) => run(IDLE, {sessionID: SESSION, background});
  host.summarize = async (system = []) => {
    const event = {sessionID: SESSION, system};
    await run('compaction', event);
    return event.system;
  };
  return host;
}

async function registered(options) {
  const host = fakeHost(options);
  await registerCompaction(host.ctx);
  return host;
}

test('@compact-between-steps a pause line starts one compaction', async () => {
  const host = await registered();
  host.messages.push(assistant(`The plan is committed.\n\n**${PAUSE}**`));
  await host.idle();
  await host.idle();
  assert.deepEqual(host.compactions, [{sessionID: SESSION}]);

  // The next pause point is another message.
  host.messages.push(assistant(PAUSE, 'msg_2'));
  await host.idle();
  assert.equal(host.compactions.length, 2);
});

test('@compact-between-steps another last line starts none', async () => {
  const host = await registered();
  for (const [id, text] of [
    ['msg_1', `I printed "${PAUSE}" before.\nAnything else?`],
    ['msg_2', 'Continue with /bobbin:go add-upload'],
  ]) {
    host.messages.push(assistant(text, id));
    await host.idle();
  }
  assert.deepEqual(host.compactions, []);
});

test('@compact-between-steps background work or a worker session starts none', async () => {
  const busy = await registered();
  busy.messages.push(assistant(PAUSE));
  await busy.idle([{type: 'subagent'}]);
  assert.deepEqual(busy.compactions, []);

  for (const options of [{agent: 'bobbin:bobbin-worker'}, {parentID: 'ses_parent'}]) {
    const host = await registered(options);
    host.messages.push(assistant(PAUSE));
    await host.idle();
    assert.deepEqual(host.compactions, [], JSON.stringify(options));
  }
});

test('@compact-between-steps a failed compaction is not repeated for the same message', async () => {
  const host = await registered({
    compact: async () => {
      throw new Error('usage limit');
    },
  });
  host.messages.push(assistant(PAUSE));
  await assert.doesNotReject(host.idle());
  await host.idle();
  assert.equal(host.compactions.length, 1);
});

test('@compact-between-steps the summary is told what to keep', async () => {
  const traces = [
    user('Suggest `/bobbin:go <change>` in a fresh session.'),
    user('Then load the skill `bobbin:conductor` and follow it.'),
    assistant(PAUSE),
    {type: 'assistant', content: [{type: 'tool', name: 'skill', state: {input: {id: 'bobbin:conductor'}}}]},
    {type: 'compaction', summary: 'Next command: /bobbin:run add-upload'},
  ];
  for (const message of traces) {
    const host = await registered();
    host.messages.push(message);
    const system = await host.summarize([{type: 'text', text: 'keep the API decision'}]);
    assert.deepEqual(system, [{type: 'text', text: 'keep the API decision'}, {type: 'text', text: KEEP}]);
    assert.equal((await host.summarize(system)).length, 2, 'not twice');
  }

  const strings = await registered();
  strings.messages.push(assistant(PAUSE));
  assert.deepEqual(await strings.summarize(['summarize']), ['summarize', KEEP]);
});

test('@compact-between-steps a session without Bobbin is not changed', async () => {
  const host = await registered();
  host.messages.push(user('add an upload'), {
    type: 'assistant',
    content: [{type: 'tool', name: 'read', state: {output: 'Type /bobbin:go add-upload'}}],
  });
  assert.deepEqual(await host.summarize(['summarize']), ['summarize']);

  const worker = await registered({agent: 'bobbin:bobbin-worker'});
  worker.messages.push(user('Story of /bobbin:run add-upload'));
  assert.deepEqual(await worker.summarize(), []);
});

test('@compact-between-steps a host without compaction registers nothing and does not fail', async () => {
  const old = fakeHost();
  delete old.ctx.session.compact;
  await registerCompaction(old.ctx);
  assert.equal(old.hooks.size, 0);

  for (const unknown of ['compaction', IDLE]) {
    const host = fakeHost();
    const {hook} = host.ctx.session;
    host.ctx.session.hook = async (name, run) => {
      if (name === unknown) throw new Error(`unknown hook ${name}`);
      return hook(name, run);
    };
    await assert.doesNotReject(registerCompaction(host.ctx));
    assert.equal(host.hooks.size, 0, unknown);
  }

  await assert.doesNotReject(registerCompaction({}));
});

test('@compact-between-steps the verify gate stays registered', async () => {
  // A stand-in for the SDK, as in registry.test.js.
  const sdk = path.join(dir, 'node_modules', '@opencode', 'plugin');
  fs.mkdirSync(sdk, {recursive: true});
  fs.writeFileSync(path.join(sdk, 'package.json'), JSON.stringify({name: '@opencode/plugin', main: 'index.js'}));
  fs.writeFileSync(path.join(sdk, 'index.js'), 'exports.Plugin = {define: (plugin) => plugin};\n');
  const entry = path.join(dir, 'index.mts');
  fs.copyFileSync(path.join(dir, 'index.ts'), entry);
  const {default: plugin} = await import(pathToFileURL(entry).href);

  const host = fakeHost();
  const none = async () => {
  };
  Object.assign(host.ctx, {command: {transform: none}, skill: {transform: none}, agent: {transform: none}});
  host.ctx.session.prompt = none;
  await plugin.setup(host.ctx);
  assert.equal(host.hooks.get(IDLE).length, 2);
  assert.equal(host.hooks.get('compaction').length, 1);

  // A host that refuses the gate's hook once must not look as if the gate were there.
  const refused = fakeHost();
  Object.assign(refused.ctx, {command: {transform: none}, skill: {transform: none}, agent: {transform: none}});
  refused.ctx.session.prompt = none;
  let tool;
  refused.ctx.tool = {
    transform: async (run) => run({
      add: (added) => {
        tool = added;
      }
    })
  };
  Object.assign(refused.ctx, {app: {version: '2.6.7'}, location: {directory: dir}});
  const {hook} = refused.ctx.session;
  let idle = 0;
  refused.ctx.session.hook = async (name, run) => {
    if (name === IDLE && idle++ === 0) throw new Error('refused');
    return hook(name, run);
  };
  await plugin.setup(refused.ctx);
  const check = JSON.parse((await tool.execute({})).content);
  assert.equal(check.host.hooks[IDLE], false);
  assert.equal(check.ok, false);
});
