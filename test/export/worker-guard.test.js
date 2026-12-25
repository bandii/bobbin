'use strict';
// The worker guard in OpenCode's permission hook, run from a staged package against a fake host
// context and a temporary repository.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {execFileSync} = require('child_process');
const {pathToFileURL} = require('url');
const {stage} = require('./helpers/stage.js');

const WORKER = 'bobbin:bobbin-worker';
const SERVERS = ['github', 'context7', 'jetbrains', 'my.server', 'git', 'git_hub'];

let dir;
let registerPermissionGuard;
test.before(() => {
  dir = stage();
  ({registerPermissionGuard} = require(path.join(dir, 'lib', 'permission-guard.js')));
});
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));

const git = (cwd, ...args) => execFileSync('git', args, {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});

const config = (extra = '') => `components:\n  app: { paths: ["**"], tests: none }\n${extra}`;

function repository(t, text = config()) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-guard-'));
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  git(repo, 'init', '-q');
  if (text !== null) fs.writeFileSync(path.join(repo, 'bobbin.yaml'), text);
  return repo;
}

// Registers the guard and returns a function that sends one permission request through it.
async function guard(directory, {servers = SERVERS, list} = {}) {
  const hooks = new Map();
  const ctx = {
    location: {directory},
    mcp: {list: list ?? (async () => ({location: {directory}, data: servers.map((name) => ({name}))}))},
    permission: {hook: async (name, run) => hooks.set(name, run)},
  };
  await registerPermissionGuard(ctx);
  assert.deepEqual([...hooks.keys()], ['evaluate']);
  return async (action, resources = ['*'], {agent = WORKER, effect = 'allow'} = {}) => {
    const event = {sessionID: 'ses_1', agent, action, resources, effect};
    await hooks.get('evaluate')(event);
    return event;
  };
}

const allowed = (event) => {
  assert.equal(event.effect, 'allow', event.message);
  assert.equal(event.message, undefined);
};
const denied = (event, message) => {
  assert.equal(event.effect, 'deny', `${event.action} ${event.resources} was not denied`);
  assert.match(event.message, message);
};

test('@add-opencode-support a worker may not commit or run other git commands that write', async (t) => {
  const ask = await guard(repository(t));
  denied(await ask('shell', ['git commit -m "x"']), /`git commit`.*the conductor commits/);
  denied(await ask('shell', ['cd "/w"', 'git push']), /`git push`/);
  denied(await ask('shell', ['bash -c "git add . && true"']), /`git add`/);
  denied(await ask('shell', ['git -c core.pager=x log']), /`git -c <\.\.\.>`/);
  denied(await ask('shell', ['git checkout main']), /`git checkout`.*To restore a file/);
});

test('@add-opencode-support a worker may run read-only git, git restore and other commands', async (t) => {
  const ask = await guard(repository(t));
  for (const command of ['git status', 'git diff --stat', 'git log -1', 'git restore a.js', 'git checkout -- a.js', 'node --test']) {
    allowed(await ask('shell', [command]));
  }
});

test('@add-opencode-support the git check needs no bobbin.yaml, and its errors let the command pass', async (t) => {
  const ask = await guard(repository(t, 'components: ['));
  denied(await ask('shell', ['git commit']), /git commit/);
  allowed(await ask('shell', ['git status']));
  allowed(await ask('shell', null));
});

test('@add-opencode-support a server entry allows every tool of that server only', async (t) => {
  const ask = await guard(repository(t, config('mcp: [context7, my.server]\n')));
  allowed(await ask('context7_query-docs'));
  allowed(await ask('context7_resolve_library'));
  allowed(await ask('my_server_read_file'));
  denied(await ask('github_get_file_contents'), /may not call `github_get_file_contents`.*context7, my\.server.*RESULT: blocked/);
});

test('@add-opencode-support a tool entry allows one action, with names normalized as OpenCode does', async (t) => {
  const ask = await guard(repository(t, config('mcp: [github/get_file_contents, my.server/read.file]\n')));
  allowed(await ask('github_get_file_contents'));
  allowed(await ask('my_server_read_file'));
  denied(await ask('github_create_issue'), /create_issue/);
  denied(await ask('github_get_file_contents_all'), /github\/get_file_contents/);
  denied(await ask('my_server_write'), /my_server_write/);
});

test('@add-opencode-support a server entry does not allow a server with a longer name', async (t) => {
  const ask = await guard(repository(t, config('mcp: [git]\n')));
  allowed(await ask('git_status'));
  denied(await ask('git_hub_create_issue'), /git_hub_create_issue/);
});

test('@add-opencode-support without an mcp list every MCP tool is denied, and other actions pass', async (t) => {
  const ask = await guard(repository(t));
  denied(await ask('context7_query-docs'), /allows no MCP tools for workers/);
  for (const action of ['read', 'edit', 'glob', 'grep', 'external_directory', 'todowrite']) allowed(await ask(action));
});

test('@add-opencode-support an unreadable MCP server list denies what could be an MCP tool', async (t) => {
  const ask = await guard(repository(t, config('mcp: [context7]\n')), {
    list: async () => {
      throw new Error('no list');
    }
  });
  denied(await ask('context7_query-docs'), /could not check the MCP call.*no list/);
  for (const action of ['read', 'edit', 'external_directory']) allowed(await ask(action));
});

test('@add-opencode-support an invalid or missing bobbin.yaml denies MCP tools and skills with the error', async (t) => {
  for (const [text, error] of [['components: [', /bobbin\.yaml/], [null, /bobbin\.yaml not found/]]) {
    const ask = await guard(repository(t, text));
    denied(await ask('context7_query-docs'), error);
    denied(await ask('skill', ['db-migration']), error);
    allowed(await ask('read'));
  }
});

test('@add-opencode-support a folder that is no repository denies MCP tools and skills', async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-norepo-'));
  t.after(() => fs.rmSync(folder, {recursive: true, force: true}));
  const ask = await guard(folder);
  denied(await ask('context7_query-docs'), /could not check the MCP call/);
  denied(await ask('skill', ['db-migration']), /could not check the skill call/);
});

test('@add-opencode-support the limits come from the main checkout, not from the worktree', async (t) => {
  const repo = repository(t, config('mcp: [context7]\n'));
  git(repo, 'add', '.');
  git(repo, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'init');
  const worktree = path.join(repo, '.bobbin', 'worktrees', 'demo');
  git(repo, 'worktree', 'add', '-q', worktree);
  fs.writeFileSync(path.join(worktree, 'bobbin.yaml'), config('mcp: [context7, github]\n'));
  const ask = await guard(worktree);
  denied(await ask('github_create_issue'), /github_create_issue/);
  allowed(await ask('context7_query-docs'));
});

test('@add-opencode-support without skills.worker any named skill but a Bobbin skill is allowed', async (t) => {
  const ask = await guard(repository(t));
  allowed(await ask('skill', ['db-migration']));
  allowed(await ask('skill', ['my-plugin:debug', 'my-plugin:debug@1.2.0']));
  denied(await ask('skill', ['bobbin:conductor']), /never run Bobbin skills \(`bobbin:conductor`\)/);
  denied(await ask('skill', []), /a skill without a name/);
});

test('@add-opencode-support with skills.worker only the listed skills are allowed', async (t) => {
  const ask = await guard(repository(t, config('skills: { worker: [db-migration] }\n')));
  allowed(await ask('skill', ['db-migration']));
  allowed(await ask('skill', ['db-migration', 'db-migration@3']));
  denied(await ask('skill', ['other']), /may not call `other`.*db-migration.*name `other`/);
  denied(await ask('skill', ['db-migration', 'other']), /may not call `other`/);
  denied(await ask('skill', ['bobbin:planning']), /Bobbin skills/);

  const none = await guard(repository(t, config('skills: { worker: [] }\n')));
  denied(await none('skill', ['db-migration']), /allows no skills for workers/);
});

test('@add-opencode-support the conductor and other agents are not restricted', async (t) => {
  // With an invalid file and no MCP list, a worker would be denied all of these but the git command.
  const ask = await guard(repository(t, 'components: ['), {
    list: async () => assert.fail('no MCP list for other agents'),
  });
  for (const agent of ['build', 'general', undefined]) {
    allowed(await ask('shell', ['git commit -m x'], {agent: agent ?? null}));
    allowed(await ask('skill', ['bobbin:conductor'], {agent: agent ?? null}));
    allowed(await ask('github_create_issue', ['*'], {agent: agent ?? null}));
  }
});

test('@add-opencode-support the guard only denies: it keeps a denial and never lifts an ask', async (t) => {
  const ask = await guard(repository(t));
  const earlier = await ask('shell', ['git commit'], {effect: 'deny'});
  assert.equal(earlier.message, undefined);
  assert.equal((await ask('shell', ['git status'], {effect: 'ask'})).effect, 'ask');
  assert.equal((await ask('shell', ['git commit'], {effect: 'ask'})).effect, 'deny');
});

test('@add-opencode-support the entrypoint registers the guard before the worker agent', async () => {
  // A stand-in for the SDK, as in registry.test.js.
  const sdk = path.join(dir, 'node_modules', '@opencode', 'plugin');
  fs.mkdirSync(sdk, {recursive: true});
  fs.writeFileSync(path.join(sdk, 'package.json'), JSON.stringify({name: '@opencode/plugin', main: 'index.js'}));
  fs.writeFileSync(path.join(sdk, 'index.js'), 'exports.Plugin = {define: (plugin) => plugin};\n');
  const entry = path.join(dir, 'index.mts');
  fs.copyFileSync(path.join(dir, 'index.ts'), entry);
  const {default: plugin} = await import(pathToFileURL(entry).href);

  const calls = [];
  const transform = (name) => ({
    transform: async () => {
      calls.push(name);
    }
  });
  await plugin.setup({
    permission: {
      hook: async (name) => {
        calls.push(`permission.${name}`);
      }
    },
    command: transform('command'),
    skill: transform('skill'),
    agent: transform('agent'),
    session: {},
  });
  assert.deepEqual(calls, ['permission.evaluate', 'command', 'skill', 'agent']);
});
