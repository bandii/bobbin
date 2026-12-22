#!/usr/bin/env node
'use strict';
// Bobbin installer, shared by install.ps1 (Windows) and install.sh (macOS, Linux).
// Checks the machine prerequisites, installs what is missing after asking (or with --yes),
// and ends with a loud summary. --check only reports. Requires Node.js; uses built-ins only.
//
// Every side effect goes through the `env` object, so tests can drive every path with fakes.

const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const TESTED_VERSIONS_FILE = path.join(REPO_ROOT, 'plugin', 'tested-versions.json');
const MARKETPLACE = 'bobbin';
const PLUGIN_ID = `bobbin@${MARKETPLACE}`;
const CLAUDE_CODE_URL = 'https://code.claude.com/docs/en/setup';
const NODE_URL = 'https://nodejs.org/en/download';
const GIT_URL = 'https://git-scm.com/downloads';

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
  const opts = {check: false, yes: false, help: false, unknown: []};
  for (const a of argv) {
    if (a === '--check') opts.check = true;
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
    nodeVersion: process.versions.node,
    homedir: os.homedir(),
    run: realRun,
    exists: fs.existsSync,
    prompt: realPrompt,
    out: (text) => process.stdout.write(`${text}\n`),
    makeTempDir: () => fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-install-')),
    removeDir: (dir) => fs.rmSync(dir, {recursive: true, force: true}),
    readTestedVersions: () => JSON.parse(fs.readFileSync(TESTED_VERSIONS_FILE, 'utf8')),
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

function buildItems(env, tested) {
  const win = env.platform === 'win32';
  const skillFile = path.join(env.homedir, '.claude', 'skills', 'openspec-propose', 'SKILL.md');

  return [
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
      label: 'OpenSpec skills for Claude Code',
      required: true,
      check() {
        return env.exists(skillFile) ? {state: 'ready', found: 'installed'} : {state: 'missing'};
      },
      // Run in a fresh temp directory, so no project files are touched.
      fix: {kind: 'command', inTempDir: true, steps: [['openspec', 'init', '--tools', 'claude', '--scope', 'global', '--no-animation', '--no-copilot-cloud']]},
    },
    {
      id: 'plugin',
      label: 'Bobbin plugin in Claude Code',
      required: true,
      check() {
        const r = env.run(['claude', 'plugin', 'list', '--json']);
        const p = r.ok ? findPlugin(r.stdout, PLUGIN_ID) : null;
        if (!p) return {state: 'missing'};
        if (p.enabled === false) return {state: 'disabled', found: p.version || 'installed'};
        return {state: 'ready', found: p.version || 'installed'};
      },
      fix: {
        kind: 'command',
        steps: (state) => {
          if (state === 'disabled') return [['claude', 'plugin', 'enable', PLUGIN_ID]];
          const r = env.run(['claude', 'plugin', 'marketplace', 'list', '--json']);
          const steps = [];
          if (!(r.ok && hasMarketplace(r.stdout, MARKETPLACE))) steps.push(['claude', 'plugin', 'marketplace', 'add', REPO_ROOT]);
          steps.push(['claude', 'plugin', 'install', PLUGIN_ID]);
          return steps;
        },
        allSteps: [
          ['claude', 'plugin', 'marketplace', 'add', REPO_ROOT],
          ['claude', 'plugin', 'install', PLUGIN_ID],
        ],
      },
    },
  ];
}

function companionItems(env, companions) {
  return companions.map((c) => ({
    id: c.id,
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
  absent: 'optional, absent'
};

function describe(result) {
  const parts = [MARK[result.state] || result.state];
  if (result.found && result.state !== 'ready') parts.push(`found ${result.found}`);
  if (result.expected && result.state !== 'ready') parts.push(`tested ${result.expected}`);
  if (result.state === 'ready' && result.found) parts.push(result.found);
  return parts.join(', ');
}

function printTable(env, rows) {
  const width = Math.max(...rows.map((r) => r.item.label.length), 10);
  env.out('');
  env.out(`${'Item'.padEnd(width)}  Status`);
  env.out(`${'-'.repeat(width)}  ${'-'.repeat(30)}`);
  for (const r of rows) env.out(`${r.item.label.padEnd(width)}  ${describe(r.result)}`);
  env.out('');
}

function fixSteps(item, state) {
  const steps = item.fix.steps;
  return typeof steps === 'function' ? steps(state) : steps || [];
}

function fixText(item, state) {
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

function printSummary(env, rows) {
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
  for (const r of wrong) {
    env.out(`  x ${r.item.label}: ${describe(r.result)}`);
    env.out(`      fix: ${fixText(r.item, r.result.state)}`);
    if (r.failure) env.out(`      last attempt failed: ${r.failure}`);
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
    env.out('Usage: install.js [--check] [--yes]\n  --check  only check and report, change nothing\n  --yes    install missing items without asking');
    return 0;
  }
  if (opts.unknown.length) {
    env.out(`Unknown option(s): ${opts.unknown.join(' ')}. Use --check, --yes or --help.`);
    return 2;
  }

  const tested = env.readTestedVersions();
  env.out(`Bobbin installer${opts.check ? ' (check only, nothing is changed)' : ''}`);
  const items = [...buildItems(env, tested), ...companionItems(env, companions)];
  const rows = items.map((item) => ({item, result: item.check()}));
  printTable(env, rows);

  const claude = rows.find((r) => r.item.id === 'claude');
  const fixable = rows.filter((r) => r.item.required && r.item.fix.kind === 'command' && r.result.state !== 'ready' && r.result.state !== 'newer');
  if (!opts.check) {
    for (const r of rows) {
      if (r.result.state === 'newer') {
        env.out(`${r.item.label} is newer than tested (found ${r.result.found}, tested ${r.result.expected}); left as it is.`);
      }
    }
  }
  if (!opts.check && fixable.length) {
    if (claude.result.state !== 'ready') {
      env.out(`Claude Code is missing. Install it first (${CLAUDE_CODE_URL}), then run this installer again.`);
      env.out('Nothing else was installed.');
    } else {
      for (const row of fixable) {
        env.out(`${row.item.label} is ${describe(row.result)}.`);
        await runFix(env, row, opts);
      }
      printTable(env, rows);
    }
  }

  printSummary(env, rows);
  return rows.some((r) => isBlocking(r) || r.failure) ? 1 : 0;
}

module.exports = {
  MARKETPLACE, PLUGIN_ID, REPO_ROOT, COMPANIONS,
  parseArgs, parseVersion, compareVersions, formatArgv, quoteForCmd, cmdLine, resolveOnPath, spawnPlan,
  findPlugin, hasMarketplace, buildItems, main, realRun,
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
