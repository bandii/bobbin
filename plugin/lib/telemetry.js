'use strict';
// The telemetry opt-out that /bobbin:setup offers. Bobbin writes nothing without a yes, and it
// sets no Claude Code settings: the variables go where the human picks, or nowhere.
//   OPENSPEC_TELEMETRY=0  the switch OpenSpec documents;
//   DO_NOT_TRACK=1        the cross-tool convention (donottrack.sh), for the other tools.
// Behavior: openspec/specs/project-setup/spec.md.

const path = require('path');

const VARS = [
  {name: 'OPENSPEC_TELEMETRY', value: '0', why: 'OpenSpec, which Bobbin drives, sends anonymous usage data without it'},
  {name: 'DO_NOT_TRACK', value: '1', why: 'the convention many command line tools honor'},
];
const START = '# bobbin: telemetry opt-out';
const END = '# end bobbin';
const WINDOWS_TARGET = 'windows-user-env';

// Short ids, never paths: a target id travels through a shell command line, and a home folder
// can hold a space.
const FILES = [
  {id: 'zshrc', parts: ['.zshrc'], shell: 'zsh'},
  {id: 'bashrc', parts: ['.bashrc'], shell: 'bash'},
  {id: 'bash_profile', parts: ['.bash_profile'], shell: 'bash'},
  {id: 'profile', parts: ['.profile'], shell: 'sh'},
  {id: 'fish', parts: ['.config', 'fish', 'config.fish'], shell: 'fish'},
];

// The variables the human has not chosen yet. An empty value is not a choice.
function missingVars(env) {
  return VARS.filter((v) => env[v.name] === undefined || env[v.name] === '');
}

// fish does not know `export`.
function linesFor(targetId, vars = VARS) {
  if (targetId === WINDOWS_TARGET) return vars.map((v) => `setx ${v.name} ${v.value}`);
  if (targetId === 'fish') return vars.map((v) => `set -gx ${v.name} ${v.value}`);
  return vars.map((v) => `export ${v.name}=${v.value}`);
}

function fileOf(home, id) {
  const f = FILES.find((x) => x.id === id);
  return f ? path.posix.join(home, ...f.parts) : null;
}

// { vars, set, missing, ready, lines, targets }. `ready` means the human already chose both, so
// setup does not ask. `offer` marks the targets setup shows: the files that exist, and the login
// shell's file even when it does not exist yet, because a fresh machine has none.
function telemetryStatus(opts = {}) {
  const env = opts.env || process.env;
  const home = (opts.home || '').replace(/\\/g, '/');
  const platform = opts.platform || process.platform;
  const exists = opts.exists || (() => false);

  const set = {};
  for (const v of VARS) set[v.name] = env[v.name] === undefined || env[v.name] === '' ? null : env[v.name];
  const missing = missingVars(env);
  const shellName = (env.SHELL || '').replace(/\\/g, '/').split('/').pop();

  const targets = platform === 'win32'
    ? [{
      kind: 'windows-user-env',
      id: WINDOWS_TARGET,
      label: 'your Windows user environment (setx)',
      exists: true,
      offer: true,
      isLoginShell: true,
      lines: linesFor(WINDOWS_TARGET, missing),
    }]
    : FILES.map((f) => {
      const file = fileOf(home, f.id);
      const here = exists(file);
      const isLoginShell = f.shell === shellName;
      return {
        kind: 'file',
        id: f.id,
        label: file,
        file,
        shell: f.shell,
        exists: here,
        isLoginShell,
        offer: here || isLoginShell,
        lines: linesFor(f.id, missing),
      };
    });

  return {vars: VARS, set, missing: missing.map((v) => v.name), ready: missing.length === 0, targets};
}

// The text to append to a startup file, or null when the file already has the block.
function blockFor(targetId, text, vars = VARS) {
  if (vars.length === 0) return null;
  if (text !== null && text.includes(START)) return null;
  const body = linesFor(targetId, vars).join('\n');
  const before = text === null || text === '' || text.endsWith('\n') ? '' : '\n';
  return `${before}\n${START}\n${body}\n${END}\n`;
}

// Writes the opt-out where the human picked. deps: { env, home, exists, read, write, run, platform }.
// Only the variables the human has not set are written, so an opt-in of theirs is never overridden.
// Returns { ok, target, written, lines } or { ok: false, error }.
function applyTelemetry(targetId, deps = {}) {
  const env = deps.env || process.env;
  const platform = deps.platform || process.platform;
  const status = telemetryStatus({env, home: deps.home, platform, exists: deps.exists});
  const target = status.targets.find((t) => t.id === targetId);
  if (!target) return {ok: false, error: `"${targetId}" is not one of the places setup offers`};

  const vars = missingVars(env);
  if (vars.length === 0) {
    return {ok: true, target: target.id, written: false, lines: [], reason: 'both variables are already set'};
  }

  if (target.kind === 'windows-user-env') {
    for (const v of vars) {
      const r = deps.run(['setx', v.name, v.value]);
      if (!r || !r.ok) return {ok: false, error: `setx ${v.name} failed: ${((r && (r.stderr || r.stdout)) || '').trim()}`};
    }
    return {ok: true, target: target.id, written: true, lines: linesFor(target.id, vars)};
  }

  let text = null;
  try {
    text = deps.read(target.file);
  } catch {
    return {ok: false, error: `${target.file} cannot be read`};
  }
  const block = blockFor(target.id, text, vars);
  if (block === null) {
    return {ok: true, target: target.id, written: false, file: target.file, lines: target.lines, reason: 'the block is already in the file'};
  }
  try {
    deps.write(target.file, block);
  } catch (err) {
    return {ok: false, error: `${target.file} cannot be written: ${err && err.message ? err.message : err}`};
  }
  return {ok: true, target: target.id, written: true, file: target.file, lines: linesFor(target.id, vars)};
}

module.exports = {telemetryStatus, applyTelemetry, blockFor, linesFor, missingVars, VARS, START, END};
