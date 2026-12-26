'use strict';
// The verify gate in OpenCode's idle hook, run from a staged package against a fake host context and
// a temporary repository with real story steps. The fake runs a child session as OpenCode does: input
// that the hook admits continues the same execution, and the parent hears of the result after that.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {execFileSync} = require('child_process');
const {pathToFileURL} = require('url');
const {stage} = require('./helpers/stage.js');

const IDLE = 'experimental.idle';
const WORKER = 'bobbin:bobbin-worker';
const STORY = 'demo.step';
const SESSION = 'ses_worker';

let dir;
let registerIdleGate;
let registerPermissionGuard;
let hostCheck;
test.before(() => {
  dir = stage();
  ({registerIdleGate} = require(path.join(dir, 'lib', 'idle-gate.js')));
  ({registerPermissionGuard} = require(path.join(dir, 'lib', 'permission-guard.js')));
  hostCheck = require(path.join(dir, 'lib', 'host-check.js'));
});
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));

const git = (cwd, ...args) => execFileSync('git', args, {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});

const CONFIG = `
components:
  app:
    paths: ["**"]
    tests: ["**/*.test.js"]
    story:
      - { name: check, cmd: ["node", "check.js"] }
retries: { max_failed_verifications: 2 }
opencode:
  models: { sonnet: acme/medium, opus: acme/large }
`;

// The step fails until the worktree has the file "fixed".
const CHECK = 'if (!require("fs").existsSync("fixed")) { console.log("the upload is still broken"); process.exit(1); }\n';

function repository(t) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-idle-'));
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  git(repo, 'init', '-q');
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), CONFIG);
  fs.writeFileSync(path.join(repo, 'check.js'), CHECK);
  git(repo, 'add', '.');
  git(repo, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'init');
  const worktree = path.join(repo, '.bobbin', 'worktrees', STORY);
  git(repo, 'worktree', 'add', '-q', worktree);
  fs.writeFileSync(path.join(worktree, 'upload.test.js'), '// @demo upload\n');
  return {repo, worktree, fix: () => fs.writeFileSync(path.join(worktree, 'fixed'), '')};
}

const assistant = (text) => ({type: 'assistant', content: [{type: 'reasoning', text: 'hm'}, {type: 'text', text}]});
const result = (value) => `STORY: ${STORY}\nRESULT: ${value}\nREASON: said so`;

function fakeHost(directory, {agent = WORKER} = {}) {
  const hooks = new Map();
  const host = {hooks, messages: [], inbox: [], reads: []};
  const answer = (data) => ({list: async () => ({location: {directory}, data})});
  const none = async () => {
  };
  host.ctx = {
    app: {version: '2.6.7'},
    location: {directory},
    model: answer([{providerID: 'acme', id: 'medium'}, {providerID: 'acme', id: 'large'}]),
    skill: {...answer([]), transform: none},
    mcp: answer([]),
    command: {transform: none},
    agent: {transform: none},
    tool: {
      transform: async (run) => run({
        add: (tool) => {
          if (tool.name === 'check') host.tool = tool;
        }
      })
    },
    permission: {hook: none},
    session: {
      hook: async (name, run) => hooks.set(name, run),
      get: async ({sessionID}) => {
        host.reads.push('get');
        return {id: sessionID, agent, location: {directory}};
      },
      context: async () => {
        host.reads.push('context');
        return host.messages;
      },
      prompt: async (input) => host.inbox.push(input),
    },
  };
  host.idle = (background = []) => hooks.get(IDLE)({sessionID: SESSION, background});
  return host;
}

async function gate(directory, options) {
  const host = fakeHost(directory, options);
  await registerIdleGate(host.ctx);
  return host;
}

// Says `text` and goes idle once; returns what the gate sent back, or null.
async function say(host, text) {
  host.messages.push(assistant(text));
  await host.idle();
  return host.inbox.shift() ?? null;
}

const counter = (repo) => {
  const file = path.join(repo, '.bobbin', 'gate', `${SESSION}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
};

test('@add-opencode-support the gate registers the idle hook and the host check then passes', async (t) => {
  const {repo} = repository(t);
  const host = fakeHost(repo);
  const watched = hostCheck.watchHooks(host.ctx);
  await registerPermissionGuard(watched.ctx);
  await registerIdleGate(watched.ctx);
  assert.deepEqual([...host.hooks.keys()], [IDLE]);
  const check = await hostCheck.hostCheck(watched.ctx, watched.hooks);
  assert.deepEqual(check.errors, []);
  assert.equal(check.host.hooks[IDLE], true);
  assert.equal(check.ok, true);
});

test('@add-opencode-support the entrypoint registers the gate so that the host check sees it', async (t) => {
  // A stand-in for the SDK, as in registry.test.js.
  const sdk = path.join(dir, 'node_modules', '@opencode', 'plugin');
  fs.mkdirSync(sdk, {recursive: true});
  fs.writeFileSync(path.join(sdk, 'package.json'), JSON.stringify({name: '@opencode/plugin', main: 'index.js'}));
  fs.writeFileSync(path.join(sdk, 'index.js'), 'exports.Plugin = {define: (plugin) => plugin};\n');
  const entry = path.join(dir, 'index.mts');
  fs.copyFileSync(path.join(dir, 'index.ts'), entry);
  const {default: plugin} = await import(pathToFileURL(entry).href);

  const host = fakeHost(repository(t).repo);
  await plugin.setup(host.ctx);
  assert.ok(host.hooks.has(IDLE));
  const check = JSON.parse((await host.tool.execute({})).content);
  assert.equal(check.host.hooks[IDLE], true);
  assert.equal(check.ok, true);
});

test('@add-opencode-support a host that lacks or refuses the hook or its session APIs is unsupported', async (t) => {
  const {repo} = repository(t);
  const cases = [
    ...['hook', 'get', 'context', 'prompt'].map((api) => (session) => delete session[api]),
    (session) => {
      session.hook = async () => {
        throw new Error('no such hook');
      };
    },
  ];
  for (const remove of cases) {
    const host = fakeHost(repo);
    remove(host.ctx.session);
    const watched = hostCheck.watchHooks(host.ctx);
    await registerIdleGate(watched.ctx);
    const check = await hostCheck.hostCheck(watched.ctx, watched.hooks);
    assert.equal(check.ok, false);
    assert.equal(check.host.hooks[IDLE], false);
    assert.match(check.errors.join('\n'), /experimental\.idle.*not registered/);
  }
});

test('@add-opencode-support a session with background work is not checked yet', async (t) => {
  const {repo} = repository(t);
  const host = await gate(repo);
  host.messages.push(assistant(result('done')));
  await host.idle([{id: 'job_1'}]);
  assert.deepEqual(host.reads, []);
  assert.deepEqual(host.inbox, []);
  assert.equal(counter(repo), null);
});

test('@add-opencode-support the gate does nothing for other agents', async (t) => {
  const {repo} = repository(t);
  for (const agent of ['build', 'general', undefined]) {
    const host = await gate(repo, {agent: agent ?? null});
    assert.equal(await say(host, result('done')), null);
    assert.deepEqual(host.reads, ['get']);
  }
  assert.equal(counter(repo), null);
});

test('@add-opencode-support a failed step resumes the same worker, and the parent hears only of verified work', async (t) => {
  const {repo, fix} = repository(t);
  const host = await gate(repo);
  const log = [];
  // One execution of the child session.
  const turns = [
    () => result('done'),
    () => {
      fix();
      return result('done');
    },
  ];
  for (const turn of turns) {
    host.messages.push(assistant(turn()));
    log.push('worker finishes');
    await host.idle();
    const input = host.inbox.shift();
    if (!input) break;
    log.push(input);
  }
  log.push('parent is notified');

  assert.equal(log.length, 4);
  assert.deepEqual([log[0], log[2], log[3]], ['worker finishes', 'worker finishes', 'parent is notified']);
  assert.equal(log[1].sessionID, SESSION);
  assert.match(log[1].text, /failed check 1 of 2[\s\S]*step "check" failed[\s\S]*the upload is still broken/);
  assert.equal(counter(repo), null);
});

test('@add-opencode-support the gate reads the final assistant message only', async (t) => {
  const {repo} = repository(t);
  const host = await gate(repo);
  host.messages.push(assistant(result('done')), {type: 'user', text: result('done')});
  assert.equal(await say(host, result('blocked')), null);
  assert.match((await say(host, 'all good')).text, /no STORY: line/);
});

test('@add-opencode-support a result that is not done lets the worker go idle without a check', async (t) => {
  const {repo} = repository(t);
  const host = await gate(repo);
  for (const value of ['blocked', 'failed']) assert.equal(await say(host, result(value)), null, value);
  assert.equal(counter(repo), null);
});

test('@add-opencode-support a used-up budget lets the worker go idle and stays recorded for the story', async (t) => {
  const {repo} = repository(t);
  const host = await gate(repo);
  assert.match((await say(host, result('done'))).text, /failed check 1 of 2/);
  assert.match((await say(host, result('done'))).text, /budget \(2\) is used up[\s\S]*RESULT: failed/);
  assert.equal(await say(host, result('done')), null);
  assert.equal(counter(repo).exhausted, true);
  assert.equal(counter(repo).story, STORY);
});

test('@add-opencode-support a gate error blocks, counts against the budget and never passes unverified', async (t) => {
  const {repo} = repository(t);
  const host = await gate(repo);
  host.ctx.session.context = async () => {
    throw new Error('no messages');
  };
  assert.match((await say(host, result('done'))).text, /blocks to be safe: no messages[\s\S]*Finish again/);
  assert.match((await say(host, result('done'))).text, /budget \(2\) is used up[\s\S]*RESULT: failed/);
  // The story is unknown, so the conductor could not see the used-up budget: the execution fails.
  await assert.rejects(host.idle(), /no messages/);
  assert.deepEqual(host.inbox, []);
});

test('@gate-block-marker an error of the gate carries the marker', async (t) => {
  const {repo} = repository(t);
  const host = await gate(repo);
  host.ctx.session.context = async () => {
    throw new Error('no messages');
  };
  const first = (await say(host, result('done'))).text;
  assert.ok(first.includes(`blocks to be safe: no messages\n[bobbin-gate-block agent=${SESSION} failure=1]\n`), first);
  assert.equal(counter(repo).last, 'verify-gate failed and blocks to be safe: no messages');
  const last = (await say(host, result('done'))).text;
  assert.ok(last.includes(`blocks to be safe: no messages\n[bobbin-gate-block agent=${SESSION} failure=2]\n`), last);
  assert.match(last, /budget \(2\) is used up/);
  assert.equal(counter(repo).last, 'verify-gate failed and blocks to be safe: no messages');
});

test('@add-opencode-support a gate that cannot keep its count fails the execution', async (t) => {
  const {repo} = repository(t);
  // A folder in the place of the counter file.
  fs.mkdirSync(path.join(repo, '.bobbin', 'gate', `${SESSION}.json`), {recursive: true});
  const host = await gate(repo);
  host.messages.push(assistant(result('done')));
  await assert.rejects(host.idle());
  assert.deepEqual(host.inbox, []);
});

test('@add-opencode-support an unreadable session fails the execution instead of passing', async (t) => {
  const host = await gate(repository(t).repo);
  host.ctx.session.get = async () => {
    throw new Error('no session');
  };
  await assert.rejects(host.idle(), /no session/);
  assert.deepEqual(host.inbox, []);
});
