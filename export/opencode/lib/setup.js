'use strict';
// The checks of /bobbin:setup in OpenCode: the tool bobbin.host.setup. It puts the shared checkSetup
// of the plugin together with the host preflight, the MCP servers and the model mappings. It only
// reads, and it reads no Claude Code settings. Behavior: the requirement "Host-aware repository setup".
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');
const {checkSetup} = require('../generated/lib/setup.js');
const {topLevel} = require('../generated/lib/git.js');
const {checkConfig} = require('./config.js');
const {hostCheck} = require('./host-check.js');

const ROOT = path.join(__dirname, '..');
const INIT_COMMAND = 'openspec init --tools opencode --scope global --no-animation --no-copilot-cloud';
// Bobbin calls both OpenSpec skills, so one alone is not enough.
const OPENSPEC_SKILLS = ['openspec-propose', 'openspec-archive-change'];

const hasOpenspecSkills = (ids) => Array.isArray(ids) && OPENSPEC_SKILLS.every((id) => ids.includes(id));

// How OpenCode builds the action name of an MCP tool, as in permission-guard.js.
const normalize = (name) => String(name).replace(/[^a-zA-Z0-9_-]/g, '_');

const allow = (action, resource) => ({action, resource, effect: 'allow'});

// The programs of every verify step, on every platform.
function stepPrograms(config) {
  const steps = [...config.full, ...Object.values(config.components).flatMap((c) => [...c.story, ...c.component])];
  return steps.flatMap((step) => ['cmd', 'windows', 'macos']
    .filter((key) => Array.isArray(step[key]) && step[key].length)
    .map((key) => step[key][0]));
}

// The V2 permission objects that workers need, in order. `config` is null without a valid bobbin.yaml.
function neededRules(config, root = ROOT) {
  const programs = ['cd', 'node', 'git', ...(config ? stepPrograms(config) : [])];
  const skills = config?.skills ?? {};
  const rules = [
    allow('edit', '.bobbin/worktrees/*'),
    ...[...new Set(programs)].map((program) => allow('shell', `${program} *`)),
    // The scripts and prompts of this package lie outside the repository.
    allow('external_directory', `${root.split(path.sep).join('/')}/*`),
    ...(config?.mcp ?? []).map((e) => allow(
      `${normalize(e.server)}_${e.tool === null ? '*' : normalize(e.tool)}`, '*')),
    ...[...new Set([...(skills.worker ?? []), ...(skills.planning ?? [])])].map((name) => allow('skill', name)),
  ];
  return [...new Map(rules.map((rule) => [`${rule.action}\n${rule.resource}`, rule])).values()];
}

// JSON with comments and trailing commas. Strings are matched first, so they stay as they are.
function parseJsonc(text) {
  const string = '("(?:\\\\.|[^"\\\\])*")';
  return JSON.parse(text
    .replace(/^\uFEFF/, '')
    .replace(new RegExp(`${string}|//[^\\n]*|/\\*[\\s\\S]*?\\*/`, 'g'), (all, quoted) => quoted ?? ' ')
    .replace(new RegExp(`${string}|,(?=\\s*[}\\]])`, 'g'), (all, quoted) => quoted ?? ''));
}

// The `permissions` rules of the user's and the repository's configuration, a later rule last.
function configuredRules(repo, {home, env}) {
  const folders = [path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'opencode'),
    repo, path.join(repo, '.opencode')];
  const rules = [];
  const warnings = [];
  for (const file of folders.flatMap((dir) => ['opencode.json', 'opencode.jsonc'].map((n) => path.join(dir, n)))) {
    if (!fs.existsSync(file)) continue;
    try {
      const {permissions} = parseJsonc(fs.readFileSync(file, 'utf8')) ?? {};
      if (Array.isArray(permissions)) {
        rules.push(...permissions.filter((r) => typeof r?.action === 'string' && typeof r.resource === 'string'));
      }
    } catch {
      // The parser's message can quote the file, which may hold secrets.
      warnings.push(`cannot read the permissions of ${file}: it is not valid JSON or JSONC`);
    }
  }
  return {rules, warnings};
}

// OpenCode's wildcards: "*" is any text, and a final " *" may be absent.
function matches(pattern, value) {
  const source = pattern.replaceAll('\\', '/')
    .replace(/[.+^${}()|[\]]/g, '\\$&')
    .replace(/\?/g, '.')
    .replace(/\*/g, '.*')
    .replace(/ \.\*$/, '( .*)?');
  return new RegExp(`^${source}$`, 's').test(value.replaceAll('\\', '/'));
}

// The last matching rule wins.
const isAllowed = (rules, needed) => rules
  .findLast((r) => matches(r.action, needed.action) && matches(r.resource, needed.resource))?.effect === 'allow';

// Runs a version command, as the shared setup does. The arguments are fixed constants.
function realRun(argv) {
  const r = spawnSync(argv[0], argv.slice(1), {
    encoding: 'utf8',
    shell: process.platform === 'win32', // npm installs openspec as a .cmd shim on Windows
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30 * 1000,
  });
  return {ok: !r.error && r.status === 0, stdout: r.stdout || '', stderr: r.stderr || ''};
}

// `options`: {root, home, env, run}, all optional.
async function setupCheck(ctx, hooks, {root = ROOT, home = os.homedir(), env = process.env, run = realRun} = {}) {
  const directory = ctx.location.directory;
  let repo;
  try {
    repo = topLevel(directory);
  } catch (err) {
    const error = run(['git', '--version']).ok ? err.message
      : 'git is not found; install Git from https://git-scm.com/downloads';
    return {ok: false, error};
  }
  const check = await hostCheck(ctx, hooks, {root});
  // OpenCode may run the plugin with another runtime than the `node` that Bobbin's scripts start.
  const node = run(['node', '--version']);
  const loaded = checkConfig(repo, {ownership: true});
  const needed = neededRules(loaded.ok ? loaded.config : null, root);
  const servers = check.mcp?.filter((s) => s.status === 'connected').map((s) => s.name);
  const state = checkSetup(repo, {
    home,
    env,
    run,
    nodeVersion: (node.ok && node.stdout.trim()) || 'missing',
    servers,
    host: {
      skillsInstalled: () => hasOpenspecSkills(check.skills),
      skillsFix: INIT_COMMAND,
      // Which rules are present depends on their order, so it is decided below.
      presentRules: () => [],
      neededRules: () => needed,
    },
  });
  const configured = configuredRules(repo, {home, env});
  return {
    ...state,
    // The shared setup does not know the OpenCode settings, so the package's reader decides.
    config: {exists: state.config.exists, ok: loaded.ok, errors: loaded.errors, warnings: loaded.warnings},
    // An invalid bobbin.yaml lists no MCP servers.
    mcp: loaded.ok || !state.mcp ? state.mcp : {...state.mcp, missing: [], unlisted: servers},
    permissions: state.permissions.map(({rule}) => ({rule, present: isAllowed(configured.rules, rule)})),
    host: check.host,
    models: check.models,
    errors: check.errors,
    warnings: [...check.warnings, ...configured.warnings],
  };
}

// Registers bobbin.host.setup; the model sees it as bobbin_host_setup.
async function registerSetup(ctx, hooks, options) {
  if (!ctx.tool?.transform) return;
  await ctx.tool.transform((draft) => {
    draft.add({
      name: 'setup',
      options: {namespace: 'bobbin.host', codemode: false},
      description: 'Bobbin setup check. Reads the state of the machine, the repository and OpenCode. '
        + 'Call it when a Bobbin command says so. It changes nothing.',
      input: {type: 'object', properties: {}, additionalProperties: false},
      execute: async () => {
        let result;
        try {
          result = await setupCheck(ctx, hooks, options);
        } catch (err) {
          result = {ok: false, error: err?.message ?? String(err)};
        }
        return {content: JSON.stringify(result)};
      },
    });
  });
}

module.exports = {INIT_COMMAND, neededRules, parseJsonc, isAllowed, setupCheck, registerSetup};
