'use strict';
// State of a project for /bobbin:setup. `checkSetup` reads only; `prepare` writes .bobbin/.gitignore.
// Behavior: openspec/specs/project-setup/spec.md.

const fs = require('fs');
const os = require('os');
const path = require('path');
const {isDeepStrictEqual} = require('util');
const {spawnSync} = require('child_process');
const {telemetryStatus} = require('./telemetry.js');
const gitLib = require('./git.js');
const {skillsInstalled, permissionRules: skillRules} = require('./skills.js');
const {DIR, ensureBobbinDir} = require('./bobbin-dir.js');
const {checkConfig} = require('./validate-config.js');
const {claudeDir} = require('./claude-dir.js');
const {permissionRules} = require('./mcp.js');

const TESTED_FILE = path.join(__dirname, '..', 'tested-versions.json');

// The first three `tasks` rules of this repository's openspec/config.yaml. A test compares them.
const STORY_RULES = [
  'Each `##` group is one story for /bobbin:run. Directly under the heading write `Story: <key>`\n'
  + '(lowercase letters, digits, hyphens; unique in the change) and `Paths: <glob>, <glob>` (the only\n'
  + 'files the story may touch), and when needed `Depends: <key>, <key>` and `Acceptance: <text>`.\n'
  + 'A change with a single group may leave out `Story`; it is one story named after the change.\n'
  + 'Write no other `##` groups. Never add a `## Workflow follow-up` section, also when the task\n'
  + 'instructions allow one; put such notes in design.md.\n',
  'Size each story for one worker attempt in a fresh context; split a group that spans several\n'
  + 'components or independent behaviors. Declare Depends only where a story needs another\'s result.\n',
  'Every task states how it is verified, with tests a worker can run. A worker cannot start a\n'
  + 'Claude session, so never put a headless `claude -p` run in a task.\n',
];

// YAML list items to insert under `rules.tasks` (4 spaces of indent, as in openspec/config.yaml).
const STORY_SNIPPET = STORY_RULES
  .map((rule) => `    - |\n${rule.replace(/\n$/, '').split('\n').map((l) => `      ${l}`).join('\n')}\n`)
  .join('');

// The last `tasks` rule of this repository's openspec/config.yaml. A test compares it.
const LESSONS_RULE = 'If `openspec/lessons.md` exists, read it before you write this artifact, and apply the\n'
  + 'lessons that touch this change. Lessons are advice; they do not lift the other rules.\n';

const LESSONS_SNIPPET = `    - |\n${LESSONS_RULE.replace(/\n$/, '').split('\n').map((l) => `      ${l}`).join('\n')}\n`;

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

// Runs a version command: { ok, stdout, stderr }. The arguments are fixed constants.
function realRun(argv) {
  const win = process.platform === 'win32';
  const r = spawnSync(argv[0], argv.slice(1), {
    encoding: 'utf8',
    shell: win, // npm installs openspec as a .cmd shim on Windows
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30 * 1000,
  });
  return {ok: !r.error && r.status === 0, stdout: r.stdout || '', stderr: r.stderr || ''};
}

// Bobbin calls both OpenSpec skills (propose and archive), so one alone is not enough.
function hasOpenspecSkills(repo, home, env) {
  const s = skillsInstalled(repo, home, env);
  return s.propose && s.archive;
}

function machineChecks(opts, tested, skills, skillsFix) {
  const run = opts.run || realRun;
  const nodeVersion = opts.nodeVersion || process.versions.node;
  const versionOf = (argv) => {
    const r = run(argv);
    return r && r.ok ? parseVersion(r.stdout || r.stderr) : null;
  };
  const item = (id, state, extra = {}) => ({id, state, ...extra});

  const git = versionOf(['git', '--version']);
  const items = [git ? item('git', 'ready', {found: git}) : item('git', 'missing', {
    fix: 'install Git from https://git-scm.com/downloads'
  })];

  const nodeFix = `install Node.js ${tested.node} or newer from https://nodejs.org/en/download`;
  const node = parseVersion(nodeVersion);
  if (!node) items.push(item('node', 'missing', {expected: `>= ${tested.node}`, fix: nodeFix}));
  else if (compareVersions(node, tested.node) < 0) items.push(item('node', 'too-old', {
    found: node,
    expected: `>= ${tested.node}`,
    fix: nodeFix
  }));
  else items.push(item('node', 'ready', {found: node}));

  const npmFix = `npm install -g @fission-ai/openspec@${tested.openspec}`;
  const spec = versionOf(['openspec', '--version']);
  if (!spec) items.push(item('openspec', 'missing', {
    expected: tested.openspec,
    fix: npmFix
  }));
  else if (compareVersions(spec, tested.openspec) < 0) items.push(item('openspec', 'other-version', {
    found: spec,
    expected: tested.openspec,
    fix: npmFix
  }));
  else if (compareVersions(spec, tested.openspec) > 0) items.push(item('openspec', 'newer', {
    found: spec,
    expected: tested.openspec,
    fix: npmFix
  }));
  else items.push(item('openspec', 'ready', {found: spec}));

  items.push(skills
    ? item('openspec-skills', 'ready', {found: 'installed'})
    : item('openspec-skills', 'missing', {fix: skillsFix}));
  return items;
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    return null;
  }
}

// `userDir` is the user's Claude Code folder, which CLAUDE_CONFIG_DIR may move.
function allowedRules(repo, userDir) {
  const files = [
    path.join(repo, '.claude', 'settings.json'),
    path.join(repo, '.claude', 'settings.local.json'),
    path.join(userDir, 'settings.json'),
  ];
  const out = new Set();
  for (const f of files) {
    const data = readJson(f);
    const allow = data && data.permissions && data.permissions.allow;
    if (Array.isArray(allow)) for (const r of allow) if (typeof r === 'string') out.add(r);
  }
  return out;
}

function stepPrograms(config) {
  const steps = [...config.full];
  for (const c of Object.values(config.components)) steps.push(...c.story, ...c.component);
  const programs = [];
  for (const s of steps) {
    for (const key of ['cmd', 'windows', 'macos']) {
      if (Array.isArray(s[key]) && s[key].length) programs.push(s[key][0]);
    }
  }
  return programs;
}

function neededRules(config) {
  const rules = ['Edit(/.bobbin/worktrees/**)', 'Bash(cd:*)', 'Bash(node:*)', 'Bash(git:*)'];
  if (config) {
    for (const p of stepPrograms(config)) rules.push(`Bash(${p}:*)`);
    rules.push(...permissionRules(config.mcp));
    const skills = config.skills || {};
    rules.push(...skillRules(skills.worker), ...skillRules(skills.planning));
  }
  return [...new Set(rules)];
}

function isIgnored(repo) {
  try {
    gitLib.git(['check-ignore', '-q', `${DIR}/worktrees`], repo);
    return true;
  } catch (err) {
    return false;
  }
}

function readIfExists(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    return null;
  }
}

// The checks that depend on the host, here for Claude Code. Another host passes all four as
// `opts.host`, and then no Claude Code folder is read:
//   skillsInstalled(repo, {home, env})  true when both OpenSpec skills are there
//   skillsFix                           the command that installs them
//   presentRules(repo, {home, env})     the permission rules the host already has (array or Set)
//   neededRules(config)                 the rules Bobbin needs, in order; config is null if invalid
// A rule may be a string or a plain object; the two lists are compared by value.
const CLAUDE_HOST = {
  skillsInstalled: (repo, {home, env}) => hasOpenspecSkills(repo, home, env),
  skillsFix: 'openspec init --tools claude --scope global --no-animation --no-copilot-cloud',
  presentRules: (repo, {home, env}) => allowedRules(repo, claudeDir({env, home})),
  neededRules,
};

// opts: { home, env, run, nodeVersion, servers, host } (servers: array of names, or undefined).
// `env` is read for CLAUDE_CONFIG_DIR, which moves the user's Claude Code folder.
function checkSetup(repo, opts = {}) {
  const home = opts.home || os.homedir();
  const env = opts.env || process.env;
  const host = opts.host || CLAUDE_HOST;
  const tested = readJson(TESTED_FILE);
  const skills = host.skillsInstalled(repo, {home, env});
  const machine = machineChecks(opts, tested, skills, host.skillsFix);

  const specConfig = ['config.yaml', 'config.yml'].map((n) => path.join(repo, 'openspec', n)).find((f) => fs.existsSync(f));
  const text = specConfig ? readIfExists(specConfig) : null;
  const firstLine = STORY_RULES[0].split('\n')[0];

  const cfg = checkConfig(repo, {ownership: true});
  const exists = !(cfg.errors.length === 1 && cfg.errors[0].code === 'config-missing');
  const config = cfg.ok ? cfg.config : null;

  const present = [...host.presentRules(repo, {home, env})];
  const permissions = host.neededRules(config)
    .map((rule) => ({rule, present: present.some((p) => isDeepStrictEqual(p, rule))}));

  let mcp = null;
  if (Array.isArray(opts.servers)) {
    const listed = [...new Set((config ? config.mcp : []).map((e) => e.server))];
    mcp = {
      missing: listed.filter((s) => !opts.servers.includes(s)),
      unlisted: opts.servers.filter((s) => !listed.includes(s)),
      none: opts.servers.length === 0,
    };
  }

  return {
    ok: true,
    machine,
    machineReady: !machine.some((m) => m.state === 'missing' || m.state === 'too-old'),
    openspec: {initialized: Boolean(specConfig), skills},
    storyRule: {present: text !== null && text.includes(firstLine), snippet: STORY_SNIPPET},
    lessonsRule: {present: text !== null && text.includes(LESSONS_RULE.split('\n')[0]), snippet: LESSONS_SNIPPET},
    bobbinDir: {gitignore: fs.existsSync(path.join(repo, DIR, '.gitignore')), ignored: isIgnored(repo)},
    config: {exists, ok: cfg.ok, errors: cfg.errors, warnings: cfg.warnings},
    permissions,
    mcp,
    telemetry: telemetryStatus({env, home, exists: (f2) => fs.existsSync(f2)}),
  };
}

// Writes .bobbin/.gitignore (through ensureBobbinDir) and nothing else.
function prepare(repo) {
  const created = !fs.existsSync(path.join(repo, DIR, '.gitignore'));
  ensureBobbinDir(repo);
  return {ok: true, created, ignored: isIgnored(repo)};
}

module.exports = {STORY_RULES, STORY_SNIPPET, LESSONS_RULE, LESSONS_SNIPPET, checkSetup, prepare};
