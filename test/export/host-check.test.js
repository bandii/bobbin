'use strict';
// The OpenCode preflight, run from a staged package against a fake host context and a temporary
// repository.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {execFileSync} = require('child_process');
const {pathToFileURL} = require('url');
const {stage} = require('./helpers/stage.js');

const IDLE = 'experimental.idle';
const GUARD = 'permission.evaluate';

let dir;
let lib;
test.before(() => {
  dir = stage();
  lib = require(path.join(dir, 'lib', 'host-check.js'));
});
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));

const CONFIG = `
components:
  app:
    paths: ["**"]
    tests: none
opencode:
  models:
    sonnet: acme/medium#high
    opus: acme/large/v2
`;

const MODELS = [
  {providerID: 'acme', id: 'medium', enabled: true, variants: [{id: 'low'}, {id: 'high'}]},
  {providerID: 'acme', id: 'large/v2', enabled: true, variants: []},
  {providerID: 'acme', id: 'tiny', enabled: true, variants: []},
  {providerID: 'acme', id: 'off', enabled: false, variants: []},
];

function git(cwd, ...args) {
  return execFileSync('git', args, {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
}

function repository(t, config = CONFIG) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-host-'));
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  git(repo, 'init', '-q');
  if (config !== null) fs.writeFileSync(path.join(repo, 'bobbin.yaml'), config);
  return repo;
}

// Only reading APIs exist, plus hook and tool registration. A call to anything else, such as a model
// switch of the session, throws.
function fakeHost(directory, {version = '2.6.7', models = MODELS, skills = [], servers = []} = {}) {
  const tools = [];
  const answer = (data) => ({list: async () => ({location: {directory}, data})});
  const ctx = {
    app: {version},
    location: {directory},
    model: answer(models),
    skill: answer(skills),
    mcp: answer(servers),
    session: {
      hook: async () => ({
        dispose: async () => {
        }
      })
    },
    permission: {
      hook: async () => ({
        dispose: async () => {
        }
      })
    },
    tool: {transform: async (run) => run({add: (tool) => tools.push(tool)})},
  };
  return {ctx, tools};
}

// The check as after a start of the plugin with a worker guard and a verify gate.
async function check(ctx) {
  const host = lib.watchHooks(ctx);
  await host.ctx.permission?.hook('evaluate', () => {
  });
  await host.ctx.session.hook(IDLE, () => {
  });
  return lib.hostCheck(host.ctx, host.hooks);
}

const aliases = (result) => Object.fromEntries(result.models.map((m) => [m.alias, m.ok ? m.ref : m.problem]));

test('@add-opencode-support @opencode-model-overrides every effective alias resolves to provider, model and variant', async (t) => {
  const result = await check(fakeHost(repository(t)).ctx);
  assert.deepEqual(result.errors, []);
  assert.equal(result.ok, true);
  assert.deepEqual(result.models, [
    {alias: 'sonnet', ref: 'acme/medium#high', provider: 'acme', model: 'medium', variant: 'high', ok: true},
    {alias: 'opus', ref: 'acme/large/v2', provider: 'acme', model: 'large/v2', variant: null, ok: true},
  ]);
});

test('@add-opencode-support the aliases of components count, and unused aliases need no mapping', async (t) => {
  const config = `
models: { worker: opus, escalator: opus, fixer: opus }
components:
  app: { paths: ["app/**"], tests: none }
  web: { paths: ["web/**"], tests: none, models: { worker: haiku } }
opencode:
  models: { opus: acme/large/v2 }
`;
  const result = await check(fakeHost(repository(t, config)).ctx);
  assert.equal(result.ok, false);
  assert.deepEqual(aliases(result), {haiku: 'unmapped', opus: 'acme/large/v2'});
  assert.match(result.errors.join('\n'), /"haiku" has no mapping/);

  const mapped = await check(fakeHost(repository(t, config.replace('{ opus:', '{ haiku: acme/tiny, opus:'))).ctx);
  assert.equal(mapped.ok, true);
});

const entries = (result) => result.models.map((m) => [m.role ?? m.alias, m.ok ? m.ref : m.problem]);

// Components with different worker and fixer aliases; `models` is the opencode.models map.
const componentsConfig = (models) => `
models: { worker: sonnet, escalator: opus, fixer: opus }
components:
  app: { paths: ["app/**"], tests: none, models: { worker: haiku } }
  web: { paths: ["web/**"], tests: none, models: { worker: opus, fixer: fable } }
opencode:
  models: ${models}
`;

test('@opencode-model-overrides a direct role wins over the mapping of its alias', async (t) => {
  const config = `${CONFIG}    worker: acme/tiny\n`;
  const result = await check(fakeHost(repository(t, config)).ctx);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.models[0],
    {role: 'worker', ref: 'acme/tiny', provider: 'acme', model: 'tiny', variant: null, ok: true});
  // The default worker alias sonnet is not used any more; opus still serves escalator and fixer.
  assert.deepEqual(entries(result), [['worker', 'acme/tiny'], ['opus', 'acme/large/v2']]);
});

test('@opencode-model-overrides direct roles cover the aliases of every component', async (t) => {
  const config = componentsConfig('{ worker: acme/tiny, escalator: acme/large/v2, fixer: "acme/medium#low" }');
  const result = await check(fakeHost(repository(t, config)).ctx);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(entries(result),
    [['worker', 'acme/tiny'], ['escalator', 'acme/large/v2'], ['fixer', 'acme/medium#low']]);
});

test('@opencode-model-overrides roles without a direct reference still need every alias they use', async (t) => {
  const result = await check(fakeHost(repository(t, componentsConfig('{ worker: acme/tiny }'))).ctx);
  assert.equal(result.ok, false);
  // haiku and sonnet serve only the worker role; opus and fable also serve escalator and fixer.
  assert.deepEqual(entries(result), [['worker', 'acme/tiny'], ['opus', 'unmapped'], ['fable', 'unmapped']]);
  assert.match(result.errors.join('\n'), /model alias "fable" has no mapping/);

  const config = componentsConfig('{ worker: acme/tiny, opus: acme/large/v2, fable: acme/medium }');
  const mapped = await check(fakeHost(repository(t, config)).ctx);
  assert.equal(mapped.ok, true);
  assert.deepEqual(entries(mapped), [['worker', 'acme/tiny'], ['opus', 'acme/large/v2'], ['fable', 'acme/medium']]);
});

test('@opencode-model-overrides an unavailable direct reference names the role, without an alias fallback', async (t) => {
  const cases = [['acme/gone', 'model-unavailable'], ['acme/off', 'model-unavailable'], ['acme/tiny#high', 'variant-unavailable']];
  for (const [ref, problem] of cases) {
    const result = await check(fakeHost(repository(t, `${CONFIG}    escalator: "${ref}"\n`)).ctx);
    assert.equal(result.ok, false, ref);
    assert.deepEqual(entries(result)[0], ['escalator', problem], ref);
    assert.equal(result.errors.length, 1, ref);
    assert.ok(result.errors[0].startsWith(`model role "escalator" (${ref}): `), result.errors[0]);
  }
});

test('@add-opencode-support a missing, disabled or unknown model and variant name the alias and reference', async (t) => {
  const cases = [
    ['acme/gone', 'model-unavailable'],
    ['other/medium', 'model-unavailable'],
    ['acme/off', 'model-unavailable'],
    ['acme/medium#max', 'variant-unavailable'],
    ['acme/tiny#high', 'variant-unavailable'],
  ];
  for (const [ref, problem] of cases) {
    const config = CONFIG.replace('acme/medium#high', ref);
    const result = await check(fakeHost(repository(t, config)).ctx);
    assert.equal(result.ok, false, ref);
    assert.equal(aliases(result).sonnet, problem, ref);
    assert.ok(result.errors.some((e) => e.includes('"sonnet"') && e.includes(ref)), `${ref}: ${result.errors}`);
  }
});

test('@add-opencode-support the variant "default" needs no entry in the model', async (t) => {
  const result = await check(fakeHost(repository(t, CONFIG.replace('acme/medium#high', 'acme/tiny#default'))).ctx);
  assert.equal(result.ok, true);
});

test('@add-opencode-support a failing model list fails the check', async (t) => {
  const {ctx} = fakeHost(repository(t));
  ctx.model.list = async () => {
    throw new Error('not ready');
  };
  const result = await check(ctx);
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /cannot list the models.*not ready/);
});

test('@add-opencode-support an older or unreadable host version is unsupported, a newer one warns', async (t) => {
  const repo = repository(t);
  for (const version of ['2.6.6', '1.18.19', '2.6.7-beta.1', 'local', undefined]) {
    const {ctx} = fakeHost(repo);
    ctx.app = {version};
    const result = await check(ctx);
    assert.equal(result.ok, false, version);
    assert.equal(result.host.ok, false, version);
    assert.match(result.errors.join('\n'), /unsupported host/);
  }
  for (const version of ['2.6.8', '2.7.0', '3.0.0']) {
    const result = await check(fakeHost(repo, {version}).ctx);
    assert.equal(result.ok, true, version);
    assert.match(result.warnings.join('\n'), /newer than the tested 2\.6\.7/);
  }
});

test('@add-opencode-support without the idle hook the host is unsupported', async (t) => {
  const repo = repository(t);
  const none = lib.watchHooks(fakeHost(repo).ctx);
  await none.ctx.session.hook('prompt', () => {
  });
  const result = await lib.hostCheck(none.ctx, none.hooks);
  assert.equal(result.ok, false);
  assert.equal(result.host.hooks[IDLE], false);
  assert.match(result.errors.join('\n'), /experimental\.idle.*not registered/);

  const {ctx} = fakeHost(repo);
  ctx.session.hook = async (name) => {
    throw new Error(`no hook ${name}`);
  };
  const refused = lib.watchHooks(ctx);
  await refused.ctx.session.hook(IDLE, () => {
  });
  const failed = await lib.hostCheck(refused.ctx, refused.hooks);
  assert.equal(failed.host.ok, false);
  assert.match(failed.errors.join('\n'), /no hook experimental\.idle/);
  await assert.rejects(refused.ctx.session.hook('prompt', () => {
  }), /no hook prompt/);
});

test('@add-opencode-support without the permission hook the host is unsupported', async (t) => {
  const repo = repository(t);
  const without = fakeHost(repo).ctx;
  delete without.permission;
  const refusing = fakeHost(repo).ctx;
  refusing.permission.hook = async () => {
    throw new Error('no permission hook');
  };
  for (const [ctx, why] of [[without, /not registered$/m], [refusing, /not registered: no permission hook/]]) {
    const result = await check(ctx);
    assert.equal(result.ok, false);
    assert.equal(result.host.ok, false);
    assert.deepEqual(result.host.hooks, {[IDLE]: true, [GUARD]: false});
    assert.match(result.errors.join('\n'), /permission\.evaluate of the worker guard/);
    assert.match(result.errors.join('\n'), why);
  }

  // The API is there, but nothing registered the hook.
  const host = lib.watchHooks(fakeHost(repo).ctx);
  await host.ctx.session.hook(IDLE, () => {
  });
  assert.equal((await lib.hostCheck(host.ctx, host.hooks)).host.hooks[GUARD], false);
});

test('@add-opencode-support a missing or invalid bobbin.yaml fails the check but not the host', async (t) => {
  for (const [config, status] of [[null, 'missing'], ['components: {}\n', 'invalid']]) {
    const result = await check(fakeHost(repository(t, config)).ctx);
    assert.equal(result.ok, false);
    assert.equal(result.host.ok, true);
    assert.equal(result.config.status, status);
    assert.ok(result.config.errors.length > 0);
    assert.deepEqual(result.models, []);
  }
});

test('@add-opencode-support the check reads the repository root from a subfolder', async (t) => {
  const repo = repository(t);
  fs.mkdirSync(path.join(repo, 'sub'));
  const result = await check(fakeHost(path.join(repo, 'sub')).ctx);
  assert.equal(result.ok, true);
});

test('@add-opencode-support skills and MCP servers are reported and never stop a run', async (t) => {
  const config = `${CONFIG}mcp: [context7, github/get_file_contents, gone]\n`;
  const {ctx} = fakeHost(repository(t, config), {
    skills: [{id: 'openspec-propose'}],
    servers: [{name: 'context7', status: {status: 'connected'}}, {name: 'github', status: {status: 'failed'}}],
  });
  const result = await check(ctx);
  assert.equal(result.ok, true);
  assert.deepEqual(result.skills, ['openspec-propose']);
  assert.deepEqual(result.mcp, [{name: 'context7', status: 'connected'}, {name: 'github', status: 'failed'}]);
  assert.equal(result.warnings.length, 2);
  assert.match(result.warnings.join('\n'), /"github"[\s\S]*"gone"/);

  ctx.mcp.list = ctx.skill.list = async () => {
    throw new Error('offline');
  };
  const blind = await check(ctx);
  assert.equal(blind.ok, true);
  assert.equal(blind.mcp, null);
  assert.equal(blind.skills, null);
});

test('@add-opencode-support the tool returns the check as text and changes nothing', async (t) => {
  const repo = repository(t);
  const {ctx, tools} = fakeHost(repo);
  const state = () => [git(repo, 'status', '--porcelain', '--untracked-files=all'),
    git(repo, 'for-each-ref'), git(repo, 'worktree', 'list'), fs.existsSync(path.join(repo, '.bobbin'))];
  const before = state();
  const host = lib.watchHooks(ctx);
  await lib.registerHostCheck(host.ctx, host.hooks);
  await host.ctx.permission.hook('evaluate', () => {
  });
  await host.ctx.session.hook(IDLE, () => {
  });

  assert.equal(tools.length, 1);
  const [tool] = tools;
  assert.deepEqual(tool.options, {namespace: 'bobbin.host', codemode: false});
  assert.equal(tool.name, 'check');
  assert.equal(tool.input.type, 'object');
  const answer = await tool.execute({}, {sessionID: 'ses_1'});
  // OpenCode rejects `output` from a tool without an output schema.
  assert.deepEqual(Object.keys(answer), ['content']);
  assert.equal(JSON.parse(answer.content).ok, true);
  assert.deepEqual(state(), before);
});

test('@add-opencode-support the entrypoint registers the check, which needs both registered hooks', async (t) => {
  const sdk = path.join(dir, 'node_modules', '@opencode', 'plugin');
  fs.mkdirSync(sdk, {recursive: true});
  fs.writeFileSync(path.join(sdk, 'package.json'), JSON.stringify({name: '@opencode/plugin', main: 'index.js'}));
  fs.writeFileSync(path.join(sdk, 'index.js'), 'exports.Plugin = {define: (plugin) => plugin};\n');
  const entry = path.join(dir, 'index.mts');
  fs.copyFileSync(path.join(dir, 'index.ts'), entry);
  const {default: plugin} = await import(pathToFileURL(entry).href);

  const {ctx, tools} = fakeHost(repository(t));
  const nothing = {
    transform: async () => {
    }
  };
  await plugin.setup({...ctx, command: nothing, agent: nothing, skill: {...ctx.skill, ...nothing}});
  assert.deepEqual(tools.map((tool) => tool.name), ['setup', 'check']);
  const result = JSON.parse((await tools[1].execute({})).content);
  // This host lacks the session calls of the verify gate, so no run may start.
  assert.deepEqual(result.host.hooks, {[IDLE]: false, [GUARD]: true});
  assert.equal(result.ok, false);
});

test('@add-opencode-support setup, run and the go run step call the preflight before anything else runs', () => {
  const read = (name) => fs.readFileSync(path.join(dir, 'commands', `${name}.md`), 'utf8');
  const tool = 'bobbin_host_check';

  const run = read('run');
  assert.ok(run.includes(tool));
  assert.ok(run.indexOf(tool) < run.indexOf('bobbin:conductor'));

  const step = read('go').split('\n').find((line) => line.startsWith('| `run` |'));
  assert.ok(step.includes(tool));
  assert.ok(step.indexOf(tool) < step.indexOf('bobbin:conductor'));

  // Setup has its own tool, which includes the host check.
  const setup = read('setup');
  assert.ok(setup.includes('bobbin_host_setup'));
  assert.ok(setup.indexOf('bobbin_host_setup') < setup.indexOf('setup.js"'));
});
