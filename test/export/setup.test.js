'use strict';
// The OpenCode setup check, run from a staged package against a fake host context, a temporary
// repository and a temporary home. A fake runner answers the version commands.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {execFileSync} = require('child_process');
const {stage} = require('./helpers/stage.js');

let dir;
let lib;
let hostCheck;
let tested;
test.before(() => {
  dir = stage();
  lib = require(path.join(dir, 'lib', 'setup.js'));
  hostCheck = require(path.join(dir, 'lib', 'host-check.js'));
  tested = require(path.join(dir, 'generated', 'tested-versions.json'));
});
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));

const CONFIG = `
components:
  app:
    paths: ["**"]
    tests: ["**/*.test.js"]
    story:
      - { name: test, cmd: ["node", "--test"] }
    component:
      - { name: all, cmd: ["npm", "test"] }
mcp: [context7, github/get_file_contents, my.server/read.file]
skills: { worker: [db-migration, my-plugin:api-style], planning: [my-plugin:api-style, doc-review] }
opencode:
  models: { sonnet: acme/medium }
`;

const SKILLS = [{id: 'openspec-propose'}, {id: 'openspec-archive-change'}];
const SERVERS = [
  {name: 'context7', status: {status: 'connected'}},
  {name: 'jetbrains', status: {status: 'connected'}},
  {name: 'github', status: {status: 'failed'}},
];

const git = (cwd, ...args) => execFileSync('git', args, {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});

function temporary(t, prefix) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(folder, {recursive: true, force: true}));
  return folder;
}

function project(t, config = CONFIG) {
  const repo = temporary(t, 'bobbin-setup-');
  git(repo, 'init', '-q');
  if (config !== null) fs.writeFileSync(path.join(repo, 'bobbin.yaml'), config);
  return {repo, home: temporary(t, 'bobbin-home-')};
}

function write(base, file, text) {
  fs.mkdirSync(path.dirname(path.join(base, file)), {recursive: true});
  fs.writeFileSync(path.join(base, file), text);
}

function fakeHost(directory, {skills = SKILLS, servers = SERVERS} = {}) {
  const tools = [];
  const answer = (data) => ({list: async () => ({location: {directory}, data})});
  const registration = async () => ({});
  return {
    tools,
    ctx: {
      app: {version: '2.6.7'},
      location: {directory},
      model: answer([{providerID: 'acme', id: 'medium', variants: []}]),
      skill: answer(skills),
      mcp: answer(servers),
      session: {hook: registration},
      permission: {hook: registration},
      tool: {transform: async (run) => run({add: (tool) => tools.push(tool)})},
    },
  };
}

// The version commands, all at the tested versions unless a test changes one.
function runner(versions = {}) {
  const all = {git: '2.50.0', node: 'v22.20.0', openspec: tested.openspec, ...versions};
  return ([program]) => ({ok: all[program] !== null, stdout: `${all[program] ?? ''}\n`, stderr: ''});
}

// The check as after a start of the plugin with both gates.
async function setup({repo, home}, {host, env = {}, versions} = {}) {
  const watched = hostCheck.watchHooks((host ?? fakeHost(repo)).ctx);
  await watched.ctx.permission.hook('evaluate', () => {
  });
  await watched.ctx.session.hook('experimental.idle', () => {
  });
  return lib.setupCheck(watched.ctx, watched.hooks, {home, env, run: runner(versions)});
}

const item = (result, id) => result.machine.find((m) => m.id === id);
const present = (result) => result.permissions.filter((p) => p.present).map((p) => `${p.rule.action} ${p.rule.resource}`);

test('@add-opencode-support the skills come from OpenCode, and both are needed', async (t) => {
  const at = project(t);
  // Skills of Claude Code on disk do not count.
  write(at.repo, '.claude/skills/openspec-archive-change/SKILL.md', 'x');
  const one = await setup(at, {host: fakeHost(at.repo, {skills: [SKILLS[0]]})});
  assert.equal(one.openspec.skills, false);
  assert.deepEqual(item(one, 'openspec-skills'), {
    id: 'openspec-skills',
    state: 'missing',
    fix: 'openspec init --tools opencode --scope global --no-animation --no-copilot-cloud',
  });

  const both = await setup(at);
  assert.equal(both.openspec.skills, true);
  assert.equal(item(both, 'openspec-skills').state, 'ready');

  const host = fakeHost(at.repo);
  host.ctx.skill.list = async () => {
    throw new Error('offline');
  };
  const blind = await setup(at, {host});
  assert.equal(blind.openspec.skills, false);
  assert.match(blind.warnings.join('\n'), /cannot list the skills.*offline/);
});

test('@add-opencode-support the Node.js version is the one of the node command', async (t) => {
  const at = project(t);
  assert.equal(item(await setup(at, {versions: {node: 'v18.0.0'}}), 'node').state, 'too-old');
  const none = await setup(at, {versions: {node: null}});
  assert.equal(item(none, 'node').state, 'missing');
  assert.equal(none.machineReady, false);
});

test('@add-opencode-support the result joins the setup state, the host check, the servers and the models', async (t) => {
  const at = project(t);
  const result = await setup(at);
  assert.equal(result.ok, true);
  assert.equal(result.host.ok, true);
  assert.equal(result.config.ok, true);
  assert.deepEqual(result.models.map((m) => [m.alias, m.ok]), [['sonnet', true], ['opus', false]]);
  assert.match(result.errors.join('\n'), /"opus" has no mapping/);
  assert.deepEqual(result.mcp, {missing: ['github', 'my.server'], unlisted: ['jetbrains'], none: false});

  assert.deepEqual((await setup(at, {host: fakeHost(at.repo, {servers: []})})).mcp.none, true);
  const host = fakeHost(at.repo);
  host.ctx.mcp.list = async () => {
    throw new Error('offline');
  };
  assert.equal((await setup(at, {host})).mcp, null);
});

const ROLE_CONFIG = CONFIG.replace('{ sonnet: acme/medium }',
  '{ worker: acme/medium, escalator: acme/medium, fixer: acme/medium }');

test('@opencode-model-overrides setup accepts direct role entries without alias mappings', async (t) => {
  const at = project(t, ROLE_CONFIG);
  const result = await setup(at);
  assert.equal(result.config.ok, true);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.models.map((m) => [m.role, m.alias, m.ok]),
    [['worker', undefined, true], ['escalator', undefined, true], ['fixer', undefined, true]]);
});

test('@opencode-model-overrides setup reports a failing role reference and changes nothing', async (t) => {
  const at = project(t, ROLE_CONFIG.replace('escalator: acme/medium', 'escalator: acme/gone'));
  const state = () => [git(at.repo, 'status', '--porcelain', '--untracked-files=all'),
    fs.readFileSync(path.join(at.repo, 'bobbin.yaml'), 'utf8'), fs.readdirSync(at.home)];
  const before = state();
  const result = await setup(at);
  assert.deepEqual(result.models.filter((m) => !m.ok).map((m) => [m.role, m.problem]),
    [['escalator', 'model-unavailable']]);
  assert.match(result.errors.join('\n'), /model role "escalator" \(acme\/gone\)/);
  assert.deepEqual(state(), before);
});

test('@add-opencode-support the permission rules are ordered V2 objects, each once', async (t) => {
  const {permissions} = await setup(project(t));
  assert.ok(permissions.every((p) => p.rule.effect === 'allow' && !p.present));
  const root = permissions.find((p) => p.rule.action === 'external_directory').rule.resource;
  assert.match(root, /\/\*$/);
  assert.ok(!root.includes('\\'));
  assert.deepEqual(permissions.map((p) => `${p.rule.action} ${p.rule.resource}`), [
    'edit .bobbin/worktrees/*',
    'shell cd *',
    'shell node *',
    'shell git *',
    'shell npm *',
    `external_directory ${root}`,
    'context7_* *',
    'github_get_file_contents *',
    'my_server_read_file *',
    'skill db-migration',
    'skill my-plugin:api-style',
    'skill doc-review',
  ]);

  const bare = await setup(project(t, null));
  assert.deepEqual(bare.permissions.map((p) => p.rule.action),
    ['edit', 'shell', 'shell', 'shell', 'external_directory']);
});

test('@add-opencode-support rules are present in the order of the configuration files, the last match wins', async (t) => {
  const at = project(t);
  write(at.home, '.config/opencode/opencode.json', JSON.stringify({
    permissions: [{action: 'shell', resource: '*', effect: 'allow'}, {action: 'edit', resource: '*', effect: 'allow'}],
  }));
  assert.deepEqual(present(await setup(at)),
    ['edit .bobbin/worktrees/*', 'shell cd *', 'shell node *', 'shell git *', 'shell npm *']);

  // The repository's files come later; comments, trailing commas and "//" in a string are allowed.
  write(at.repo, 'opencode.jsonc', `{
    // ask again for edits
    "$schema": "https://opencode.ai/config.json",
    "permissions": [
      { "action": "edit", "resource": "*", "effect": "ask" }, /* and no npm */
      { "action": "shell", "resource": "npm *", "effect": "deny" },
    ],
  }`);
  write(at.repo, '.opencode/opencode.json', JSON.stringify({
    permissions: [{action: 'context7_*', resource: '*', effect: 'allow'}, {action: 'skill', resource: 'doc-*', effect: 'allow'}],
  }));
  assert.deepEqual(present(await setup(at)),
    ['shell cd *', 'shell node *', 'shell git *', 'context7_* *', 'skill doc-review']);

  // XDG_CONFIG_HOME moves the user's folder.
  const other = temporary(t, 'bobbin-xdg-');
  assert.ok(!present(await setup(at, {env: {XDG_CONFIG_HOME: other}})).includes('shell cd *'));
});

test('@add-opencode-support a broken configuration file warns without quoting it', async (t) => {
  const at = project(t);
  write(at.repo, 'opencode.json', '{"apiKey": "secret-value" oops}');
  const result = await setup(at);
  assert.match(result.warnings.join('\n'), /opencode\.json: it is not valid JSON/);
  assert.ok(!JSON.stringify(result).includes('secret-value'));
});

test('@add-opencode-support a folder outside git and a missing git answer with an error', async (t) => {
  const folder = temporary(t, 'bobbin-nogit-');
  const at = {repo: folder, home: folder};
  assert.equal((await setup(at)).ok, false);
  assert.match((await setup(at, {versions: {git: null}})).error, /git is not found.*git-scm\.com/);
});

test('@add-opencode-support the tool returns the check as text, writes nothing and reads no Claude settings', async (t) => {
  const at = project(t);
  write(at.repo, '.claude/settings.json', JSON.stringify({permissions: {allow: ['Bash(git:*)']}}));
  write(at.repo, 'opencode.json', '{}');
  const state = () => [git(at.repo, 'status', '--porcelain', '--untracked-files=all'),
    fs.readFileSync(path.join(at.repo, 'opencode.json'), 'utf8'), fs.readdirSync(at.home)];
  const before = state();
  const read = [];
  const original = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (file, ...rest) => {
    read.push(String(file));
    return original(file, ...rest);
  });

  const host = fakeHost(at.repo);
  const watched = hostCheck.watchHooks(host.ctx);
  await lib.registerSetup(watched.ctx, watched.hooks, {home: at.home, env: {}, run: runner()});
  const [tool] = host.tools;
  assert.equal(tool.name, 'setup');
  assert.deepEqual(tool.options, {namespace: 'bobbin.host', codemode: false});
  const answer = await tool.execute({});
  assert.deepEqual(Object.keys(answer), ['content']);
  const result = JSON.parse(answer.content);
  assert.equal(result.ok, true);
  assert.deepEqual(present(result), []);
  t.mock.restoreAll();
  assert.ok(read.length > 0);
  assert.deepEqual(read.filter((file) => /[\\/]\.claude[\\/]/.test(file)), []);
  assert.deepEqual(state(), before);
});
