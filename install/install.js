#!/usr/bin/env node
'use strict';
// Bobbin installer, shared by install.ps1 (Windows) and install.sh (macOS, Linux).
// Checks the machine prerequisites, installs what is missing after asking (or with --yes),
// and ends with a loud summary. --check only reports. --host selects Claude Code (the default),
// OpenCode or both. Requires Node.js; uses built-ins only.
//
// Every side effect goes through the `env` object, so tests can drive every path with fakes.

const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');
const {claudeDir} = require('../plugin/lib/claude-dir.js');

const REPO_ROOT = path.resolve(__dirname, '..');
const TESTED_VERSIONS_FILE = path.join(REPO_ROOT, 'plugin', 'tested-versions.json');
const MARKETPLACE = 'bandii';
const MARKETPLACE_URL = 'https://github.com/bandii/claude-marketplace.git';
const PLUGIN_ID = `bobbin@${MARKETPLACE}`;
// Bobbin loaded from a clone, for development. Recognized, never installed.
const CLONE_PLUGIN_ID = 'bobbin@bobbin';
const CLAUDE_CODE_URL = 'https://code.claude.com/docs/en/setup';
const NODE_URL = 'https://nodejs.org/en/download';
const GIT_URL = 'https://git-scm.com/downloads';
const OPENCODE_URL = 'https://opencode.ai';
const OPENCODE_DIR = path.join(REPO_ROOT, 'export', 'opencode');
const OPENCODE_PACKAGE = '@bandii/bobbin';
const HOSTS = ['claude', 'opencode', 'both'];
const USAGE = `Usage: install.js [--host claude|opencode|both] [--check] [--yes]
  --host   the host to prepare; claude is the default
  --check  only check and report, change nothing
  --yes    install missing items without asking`;

// Optional companions: other Claude Code plugins Bobbin can use when present.
// { id: 'name@marketplace', label, why, install: [[...argv], ...] }.
const COMPANIONS = [
  {
    id: 'memsearch@memsearch-plugins',
    label: 'memsearch plugin',
    why: 'optional: keeps memory across sessions and changes. Install: claude plugin marketplace add zilliztech/memsearch, then claude plugin install memsearch@memsearch-plugins',
  },
  {
    id: 'compound-engineering@compound-engineering-plugin',
    label: 'Compound Engineering plugin',
    why: 'optional: skills for debugging and review that bobbin.yaml can name. Install: claude plugin marketplace add EveryInc/compound-engineering-plugin, then claude plugin install compound-engineering@compound-engineering-plugin',
  },
];

// ---------------------------------------------------------------- helpers

function parseArgs(argv) {
  const opts = {check: false, yes: false, help: false, host: 'claude', badHost: null, unknown: []};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--host') {
      const value = argv[i + 1];
      const given = value !== undefined && !value.startsWith('-');
      if (given) i++;
      if (HOSTS.includes(value)) opts.host = value;
      else opts.badHost = given ? `"${value}"` : '(none)';
    } else if (a === '--check') opts.check = true;
    else if (a === '--yes' || a === '-y') opts.yes = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else opts.unknown.push(a);
  }
  return opts;
}

function parseVersion(text) {
  const m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(String(text || ''));
  return m ? `${m[1]}.${m[2]}.${m[3] || 0}` : null;
}

function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) < (pb[i] || 0) ? -1 : 1;
  }
  return 0;
}

function formatArgv(argv) {
  return argv.map((a) => (/^[\w@%+=:,./\\-]+$/.test(a) ? a : `"${a}"`)).join(' ');
}

// cmd.exe quoting for .cmd/.bat shims on Windows. Arguments come from this script's own
// constants and paths; anything cmd.exe would still expand inside quotes is refused.
function quoteForCmd(arg) {
  if (/[%!"\r\n]/.test(arg)) throw new Error(`Refusing to pass ${JSON.stringify(arg)} through cmd.exe`);
  return /^[\w@+=:,./\\-]+$/.test(arg) ? arg : `"${arg}"`;
}

function cmdLine(file, args) {
  return `"${[file, ...args].map(quoteForCmd).join(' ')}"`;
}

function resolveOnPath(name, {platform = process.platform, envVars = process.env, exists = fs.existsSync} = {}) {
  if (platform !== 'win32') return name;
  if (/[\\/]/.test(name)) return name;
  const dirs = (envVars.PATH || envVars.Path || '').split(';').filter(Boolean);
  const exts = (envVars.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean);
  const hasExt = /\.[^.\\/]+$/.test(name);
  for (const dir of dirs) {
    if (hasExt && exists(path.join(dir, name))) return path.join(dir, name);
    for (const ext of exts) {
      const full = path.join(dir, name + ext.toLowerCase());
      if (exists(full)) return full;
    }
  }
  return null;
}

// Spawn plan for an argument array: never a shell, except cmd.exe for Windows shims.
function spawnPlan(argv, opts = {}) {
  const platform = opts.platform || process.platform;
  const [name, ...args] = argv;
  if (platform !== 'win32') return {file: name, args, options: {}};
  const file = resolveOnPath(name, opts);
  if (!file) return {missing: true};
  if (/\.(cmd|bat)$/i.test(file)) {
    const comspec = (opts.envVars || process.env).ComSpec || 'cmd.exe';
    return {file: comspec, args: ['/d', '/s', '/c', cmdLine(file, args)], options: {windowsVerbatimArguments: true}};
  }
  return {file, args, options: {}};
}

function realRun(argv, {cwd, inherit = false} = {}) {
  const plan = spawnPlan(argv);
  if (plan.missing) return {ok: false, status: null, stdout: '', stderr: '', notFound: true};
  const r = spawnSync(plan.file, plan.args, {
    ...plan.options,
    cwd,
    encoding: 'utf8',
    stdio: inherit ? ['inherit', 'pipe', 'pipe'] : ['ignore', 'pipe', 'pipe'],
    timeout: 15 * 60 * 1000,
    maxBuffer: 32 * 1024 * 1024,
  });
  const notFound = Boolean(r.error && r.error.code === 'ENOENT');
  return {
    ok: !r.error && r.status === 0,
    status: r.status,
    stdout: r.stdout || '',
    stderr: r.stderr || (r.error ? r.error.message : ''),
    notFound
  };
}

function realPrompt(question) {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY) {
      process.stdout.write(`${question} [y/N] (no terminal, answering no)\n`);
      resolve(false);
      return;
    }
    const rl = require('readline').createInterface({input: process.stdin, output: process.stdout});
    rl.question(`${question} [y/N] `, (answer) => {
      rl.close();
      resolve(/^y(es)?$/i.test(answer.trim()));
    });
  });
}

function createEnv() {
  return {
    platform: process.platform,
    envVars: process.env,
    nodeVersion: process.versions.node,
    homedir: os.homedir(),
    run: realRun,
    exists: fs.existsSync,
    prompt: realPrompt,
    out: (text) => process.stdout.write(`${text}\n`),
    makeTempDir: () => fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-install-')),
    removeDir: (dir) => fs.rmSync(dir, {recursive: true, force: true}),
    readTestedVersions: () => JSON.parse(fs.readFileSync(TESTED_VERSIONS_FILE, 'utf8')),
    // The tested OpenCode version, and the version of the OpenCode package in this clone.
    readOpencodeVersions: () => ({
      opencode: JSON.parse(fs.readFileSync(path.join(OPENCODE_DIR, 'tested-versions.json'), 'utf8')).opencode,
      bobbin: JSON.parse(fs.readFileSync(path.join(OPENCODE_DIR, 'package.json'), 'utf8')).version,
    }),
  };
}

// ---------------------------------------------------------------- checks

function versionOf(env, argv) {
  const r = env.run(argv);
  return r.ok ? parseVersion(r.stdout || r.stderr) : null;
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// `claude plugin list --json`: [{ id, enabled, ... }]
function findPlugin(listJson, id) {
  const list = parseJson(listJson);
  if (!Array.isArray(list)) return null;
  return list.find((p) => p && p.id === id) || null;
}

// `claude plugin marketplace list --json`: [{ name, ... }]
function hasMarketplace(listJson, name) {
  const list = parseJson(listJson);
  return Array.isArray(list) && list.some((m) => m && m.name === name);
}

// `opencode plugin list` is read as text: the line that names the package, with its version and state
// when the line has them. Null when no line names it.
function findOpencodePackage(listText, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?<![\\w@/-])${escaped}(?![\\w/-])(?:@(\\d+\\.\\d+\\.\\d+))?`);
  for (const line of String(listText || '').replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/)) {
    const m = pattern.exec(line);
    if (!m) continue;
    const rest = line.slice(m.index + m[0].length);
    const version = m[1] || (/(?<![\d.])v?(\d+\.\d+\.\d+)/.exec(rest) || [])[1] || null;
    return {version, disabled: /\bdisabled\b/i.test(line), failed: /\b(?:failed|error)\b/i.test(line)};
  }
  return null;
}

// Items without a `target` are common to all hosts. An item with `hostCli` is the host itself:
// while it is missing, nothing is installed.
function buildItems(env, tested, {hosts = ['claude'], opencode} = {}) {
  const win = env.platform === 'win32';
  const claudeSkills = path.join(claudeDir({env: env.envVars, home: env.homedir}), 'skills');
  // Bobbin from this clone or from the public marketplace; an enabled one comes first.
  const installedPlugin = () => {
    const r = env.run(['claude', 'plugin', 'list', '--json']);
    if (!r.ok) return null;
    const found = [PLUGIN_ID, CLONE_PLUGIN_ID].map((id) => findPlugin(r.stdout, id)).filter(Boolean);
    return found.find((p) => p.enabled !== false) || found[0] || null;
  };

  const items = [
    {
      id: 'git',
      label: win ? 'Git for Windows' : 'Git',
      required: true,
      check() {
        const v = versionOf(env, ['git', '--version']);
        return v ? {state: 'ready', found: v} : {state: 'missing'};
      },
      fix: {kind: 'bootstrap', text: `run the Bobbin install script again, or install from ${GIT_URL}`},
    },
    {
      id: 'node',
      label: 'Node.js',
      required: true,
      check() {
        const v = parseVersion(env.nodeVersion);
        if (!v) return {state: 'missing', expected: `>= ${tested.node}`};
        if (compareVersions(v, tested.node) < 0) return {state: 'too-old', found: v, expected: `>= ${tested.node}`};
        return {state: 'ready', found: v};
      },
      fix: {
        kind: 'bootstrap',
        text: `run the Bobbin install script again, or install Node.js ${tested.node} or newer from ${NODE_URL}`
      },
    },
    {
      id: 'npm',
      label: 'npm',
      required: true,
      check() {
        const v = versionOf(env, ['npm', '--version']);
        return v ? {state: 'ready', found: v} : {state: 'missing'};
      },
      fix: {kind: 'link', text: `npm comes with Node.js; reinstall Node.js from ${NODE_URL}`},
    },
    {
      id: 'claude',
      target: 'claude',
      hostCli: true,
      stopMessage: () => `Claude Code is missing. Install it first (${CLAUDE_CODE_URL}), then run this installer again.`,
      label: 'Claude Code CLI',
      required: true,
      check() {
        const v = versionOf(env, ['claude', '--version']);
        return v ? {state: 'ready', found: v} : {state: 'missing'};
      },
      fix: {kind: 'link', text: `install Claude Code first: ${CLAUDE_CODE_URL} (the installer does not install it)`},
    },
    {
      id: 'openspec',
      label: 'OpenSpec CLI',
      required: true,
      check() {
        const v = versionOf(env, ['openspec', '--version']);
        if (!v) return {state: 'missing', expected: tested.openspec};
        if (v !== tested.openspec) {
          const state = compareVersions(v, tested.openspec) > 0 ? 'newer' : 'other-version';
          return {state, found: v, expected: tested.openspec};
        }
        return {state: 'ready', found: v};
      },
      fix: {kind: 'command', steps: [['npm', 'install', '-g', `@fission-ai/openspec@${tested.openspec}`]]},
    },
    {
      id: 'openspec-skills',
      target: 'claude',
      label: 'OpenSpec skills for Claude Code',
      required: true,
      check() {
        // Bobbin calls both skills.
        const found = ['openspec-propose', 'openspec-archive-change']
          .every((skill) => env.exists(path.join(claudeSkills, skill, 'SKILL.md')));
        return found ? {state: 'ready', found: 'installed'} : {state: 'missing'};
      },
      // Run in a fresh temp directory, so no project files are touched.
      fix: {kind: 'command', inTempDir: true, steps: [['openspec', 'init', '--tools', 'claude', '--scope', 'global', '--no-animation', '--no-copilot-cloud']]},
    },
    {
      id: 'plugin',
      target: 'claude',
      label: 'Bobbin plugin in Claude Code',
      required: true,
      check() {
        const p = installedPlugin();
        if (!p) return {state: 'missing'};
        if (p.enabled === false) return {state: 'disabled', found: p.version || 'installed'};
        return {state: 'ready', found: p.version || 'installed'};
      },
      fix: {
        kind: 'command',
        steps: (state) => {
          if (state === 'disabled') return [['claude', 'plugin', 'enable', (installedPlugin() || {id: PLUGIN_ID}).id]];
          const r = env.run(['claude', 'plugin', 'marketplace', 'list', '--json']);
          const steps = [];
          if (!(r.ok && hasMarketplace(r.stdout, MARKETPLACE))) steps.push(['claude', 'plugin', 'marketplace', 'add', MARKETPLACE_URL]);
          steps.push(['claude', 'plugin', 'install', PLUGIN_ID]);
          return steps;
        },
        allSteps: [
          ['claude', 'plugin', 'marketplace', 'add', MARKETPLACE_URL],
          ['claude', 'plugin', 'install', PLUGIN_ID],
        ],
      },
    },
  ];
  if (hosts.includes('opencode')) {
    // The host CLI is listed beside the Claude CLI, before anything that is installed.
    const at = items.findIndex((i) => i.id === 'openspec');
    const [cli, ...rest] = opencodeItems(env, opencode);
    items.splice(at, 0, cli);
    items.push(...rest);
  }
  return items.filter((i) => !i.target || hosts.includes(i.target));
}

function opencodeItems(env, {opencode: testedHost, bobbin}) {
  const configHome = (env.envVars && env.envVars.XDG_CONFIG_HOME) || path.join(env.homedir, '.config');
  const skillDirs = [path.join(configHome, 'opencode', 'skills'), path.join(env.homedir, '.opencode', 'skills')];
  const spec = `${OPENCODE_PACKAGE}@${bobbin}`;
  const quickStart = path.join(REPO_ROOT, 'docs', 'quick-start.md');

  return [
    {
      id: 'opencode',
      target: 'opencode',
      hostCli: true,
      stopMessage: (state) => `OpenCode is ${state === 'too-old' ? 'too old' : 'missing'}. Install OpenCode ${testedHost} or newer first (${OPENCODE_URL}), then run this installer again.`,
      label: 'OpenCode CLI',
      required: true,
      check() {
        const v = versionOf(env, ['opencode', '--version']);
        if (!v) return {state: 'missing', expected: `>= ${testedHost}`};
        const order = compareVersions(v, testedHost);
        if (order < 0) return {state: 'too-old', found: v, expected: `>= ${testedHost}`};
        return order > 0 ? {state: 'newer', found: v, expected: testedHost} : {state: 'ready', found: v};
      },
      fix: {
        kind: 'link',
        text: `install OpenCode ${testedHost} or newer: ${OPENCODE_URL} (the installer does not install it)`,
        newerText: 'nothing to do, unless Bobbin misbehaves with this version',
      },
    },
    {
      id: 'opencode-skills',
      target: 'opencode',
      label: 'OpenSpec skills for OpenCode',
      required: true,
      check() {
        // Bobbin calls both skills.
        const found = ['openspec-propose', 'openspec-archive-change']
          .every((skill) => skillDirs.some((dir) => env.exists(path.join(dir, skill, 'SKILL.md'))));
        return found ? {state: 'ready', found: 'installed'} : {state: 'missing'};
      },
      fix: {kind: 'command', inTempDir: true, steps: [['openspec', 'init', '--tools', 'opencode', '--scope', 'global', '--no-animation', '--no-copilot-cloud']]},
    },
    {
      id: 'opencode-package',
      target: 'opencode',
      label: 'Bobbin package in OpenCode',
      required: true,
      check() {
        const r = env.run(['opencode', 'plugin', 'list']);
        const p = r.ok ? findOpencodePackage(r.stdout, OPENCODE_PACKAGE) : null;
        if (!p) return {state: 'missing'};
        if (p.disabled) return {state: 'disabled', found: p.version || 'installed'};
        if (p.failed) return {state: 'not-loaded', found: p.version || 'installed'};
        if (p.version && p.version !== bobbin) {
          const state = compareVersions(p.version, bobbin) > 0 ? 'newer' : 'other-version';
          return {state, found: p.version, expected: bobbin};
        }
        return {state: 'ready', found: p.version || 'installed'};
      },
      fix: {
        kind: 'command',
        steps: [['opencode', 'plugin', 'add', spec]],
        // States that adding the package again does not repair.
        manual: (state) => ({
          disabled: 'enable the package in your OpenCode configuration',
          'not-loaded': 'OpenCode lists the package with an error; see the OpenCode log',
        })[state] || null,
        failureHint: `npm may not offer ${spec} yet. To load Bobbin from a clone, see "OpenCode from a clone" in ${quickStart}`,
      },
    },
  ];
}

function companionItems(env, companions) {
  return companions.map((c) => ({
    id: c.id,
    target: 'claude',
    label: c.label || c.id,
    required: false,
    check() {
      const r = env.run(['claude', 'plugin', 'list', '--json']);
      const p = r.ok ? findPlugin(r.stdout, c.id) : null;
      return p && p.enabled !== false ? {state: 'ready', found: p.version || 'installed'} : {state: 'absent'};
    },
    fix: {kind: 'optional', text: c.why || `optional: claude plugin install ${c.id}`},
  }));
}

// ---------------------------------------------------------------- output

const MARK = {
  ready: 'ready',
  missing: 'MISSING',
  'too-old': 'TOO OLD',
  'other-version': 'OTHER VERSION',
  newer: 'NEWER',
  disabled: 'DISABLED',
  'not-loaded': 'NOT LOADED',
  absent: 'optional, absent'
};

function describe(result) {
  const parts = [MARK[result.state] || result.state];
  if (result.found && result.state !== 'ready') parts.push(`found ${result.found}`);
  if (result.expected && result.state !== 'ready') parts.push(`tested ${result.expected}`);
  if (result.state === 'ready' && result.found) parts.push(result.found);
  return parts.join(', ');
}

const TARGETS = {claude: 'Claude Code', opencode: 'OpenCode'};

// The rows of each selected target apart from the common ones. Claude Code alone, the default, stays
// one list.
function sections(rows, hosts) {
  if (!hosts.includes('opencode')) return [{title: null, rows}];
  return [
    {title: 'Common', rows: rows.filter((r) => !r.item.target)},
    ...hosts.map((host) => ({title: `${TARGETS[host]} target`, rows: rows.filter((r) => r.item.target === host)})),
  ];
}

function printTable(env, rows, hosts) {
  const width = Math.max(...rows.map((r) => r.item.label.length), 10);
  env.out('');
  env.out(`${'Item'.padEnd(width)}  Status`);
  env.out(`${'-'.repeat(width)}  ${'-'.repeat(30)}`);
  for (const section of sections(rows, hosts)) {
    if (section.title) env.out(`[${section.title}]`);
    for (const r of section.rows) env.out(`${r.item.label.padEnd(width)}  ${describe(r.result)}`);
  }
  env.out('');
}

function fixSteps(item, state) {
  const steps = item.fix.steps;
  return typeof steps === 'function' ? steps(state) : steps || [];
}

function manualText(item, state) {
  return item.fix.manual ? item.fix.manual(state) : null;
}

function fixText(item, state) {
  const manual = manualText(item, state);
  if (manual) return manual;
  if (state === 'newer' && item.fix.newerText) return item.fix.newerText;
  if (state === 'newer' && item.fix.kind === 'command') {
    const install = item.fix.steps.map(formatArgv).join('\n        then: ');
    return `keep it, or install the tested version: ${install}`;
  }
  if (item.fix.kind !== 'command') return item.fix.text;
  const steps = item.fix.allSteps && state !== 'disabled' ? item.fix.allSteps : fixSteps(item, state);
  return steps.map(formatArgv).join('\n        then: ');
}

// Ready and "other-version" items work; anything else required is missing or wrong.
function isBlocking(row) {
  return row.item.required && !['ready', 'other-version', 'newer'].includes(row.result.state);
}

function printSummary(env, rows, hosts) {
  const wrong = rows.filter((r) => r.item.required && r.result.state !== 'ready');
  const optional = rows.filter((r) => !r.item.required && r.result.state !== 'ready');
  if (optional.length) {
    env.out('Optional (not required, not installed by this script):');
    for (const r of optional) env.out(`  - ${r.item.label}: ${describe(r.result)}. ${r.item.fix.text}`);
    env.out('');
  }
  if (!wrong.length) {
    env.out('All required items are ready.');
    return;
  }
  const bar = '='.repeat(64);
  env.out(bar);
  env.out(rows.some(isBlocking) ? '!!! MISSING OR WRONG - Bobbin is NOT ready !!!' : '!!! NOT AS TESTED - Bobbin may work, check these !!!');
  env.out(bar);
  for (const section of sections(wrong, hosts)) {
    if (section.title && section.rows.length) env.out(`[${section.title}]`);
    for (const r of section.rows) {
      env.out(`  x ${r.item.label}: ${describe(r.result)}`);
      env.out(`      fix: ${fixText(r.item, r.result.state)}`);
      if (!r.failure) continue;
      env.out(`      last attempt failed: ${r.failure}`);
      if (!r.item.fix.failureHint) continue;
      for (const line of (r.output || '').split('\n').filter(Boolean)) env.out(`      | ${line}`);
      env.out(`      ${r.item.fix.failureHint}`);
    }
  }
  if (hosts.length > 1) {
    for (const host of hosts) {
      const failed = rows.some((r) => (!r.item.target || r.item.target === host) && (isBlocking(r) || r.failure));
      env.out(`${TARGETS[host]}: ${failed ? 'NOT ready' : 'ready to use'}`);
    }
  }
  env.out(bar);
}

// ---------------------------------------------------------------- main

async function runFix(env, row, opts) {
  const {item} = row;
  const steps = fixSteps(item, row.result.state);
  for (const step of steps) env.out(`  ${formatArgv(step)}`);
  const ok = opts.yes ? true : await env.prompt(`Install ${item.label} with the command(s) above?`);
  if (!ok) {
    env.out(`  skipped ${item.label}`);
    return;
  }
  const cwd = item.fix.inTempDir ? env.makeTempDir() : undefined;
  try {
    for (const step of steps) {
      env.out(`> ${formatArgv(step)}`);
      const r = env.run(step, {cwd, inherit: true});
      if (r.stdout && r.stdout.trim()) env.out(r.stdout.trimEnd());
      if (!r.ok) {
        row.output = [r.stdout, r.stderr].map((text) => (text || '').trim()).filter(Boolean).join('\n');
        if (r.stderr && r.stderr.trim()) env.out(r.stderr.trimEnd());
        row.failure = `${formatArgv(step)} exited with ${r.notFound ? 'command not found' : `code ${r.status}`}`;
        env.out(`  FAILED: ${row.failure}`);
        return;
      }
    }
  } finally {
    if (cwd) env.removeDir(cwd);
  }
  row.result = item.check();
  if (row.result.state !== 'ready') row.failure = `still ${describe(row.result)} after the install`;
}

async function main(argv, env = createEnv(), {companions = COMPANIONS} = {}) {
  const opts = parseArgs(argv);
  if (opts.help) {
    env.out(USAGE);
    return 0;
  }
  if (opts.badHost) {
    env.out(`Invalid --host value: ${opts.badHost}. Use --host claude, --host opencode or --host both. Nothing was changed.`);
    return 2;
  }
  if (opts.unknown.length) {
    env.out(`Unknown option(s): ${opts.unknown.join(' ')}. Use --host, --check, --yes or --help.`);
    return 2;
  }

  const tested = env.readTestedVersions();
  env.out(`Bobbin installer${opts.check ? ' (check only, nothing is changed)' : ''}`);
  const hosts = opts.host === 'both' ? ['claude', 'opencode'] : [opts.host];
  const opencode = hosts.includes('opencode') ? env.readOpencodeVersions() : undefined;
  const items = [
    ...buildItems(env, tested, {hosts, opencode}),
    ...(hosts.includes('claude') ? companionItems(env, companions) : []),
  ];
  const rows = items.map((item) => ({item, result: item.check()}));
  printTable(env, rows, hosts);

  const fixable = rows.filter((r) => r.item.required && r.item.fix.kind === 'command' && r.result.state !== 'ready' && r.result.state !== 'newer'
    && !manualText(r.item, r.result.state));
  if (!opts.check) {
    for (const r of rows) {
      if (r.result.state === 'newer') {
        env.out(`${r.item.label} is newer than tested (found ${r.result.found}, tested ${r.result.expected}); left as it is.`);
      }
    }
  }
  if (!opts.check && fixable.length) {
    const absent = rows.filter((r) => r.item.hostCli && !['ready', 'newer'].includes(r.result.state));
    if (absent.length) {
      for (const r of absent) env.out(r.item.stopMessage(r.result.state));
      env.out('Nothing else was installed.');
    } else {
      for (const row of fixable) {
        env.out(`${row.item.label} is ${describe(row.result)}.`);
        await runFix(env, row, opts);
      }
      printTable(env, rows, hosts);
    }
  }

  printSummary(env, rows, hosts);
  return rows.some((r) => isBlocking(r) || r.failure) ? 1 : 0;
}

module.exports = {
  MARKETPLACE, PLUGIN_ID, REPO_ROOT, COMPANIONS, OPENCODE_PACKAGE, findOpencodePackage,
  parseArgs, parseVersion, compareVersions, formatArgv, quoteForCmd, cmdLine, resolveOnPath, spawnPlan,
  findPlugin, hasMarketplace, buildItems, createEnv, main, realRun,
};

if (require.main === module) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      process.stderr.write(`Bobbin installer failed: ${err && err.stack ? err.stack : err}\n`);
      process.exit(1);
    },
  );
}
