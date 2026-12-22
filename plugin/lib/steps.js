'use strict';
// Runs verification steps from bobbin.yaml: picks the platform command, fills in {id}, {id_safe},
// {change} and {change_safe}, starts the argument array without a shell, and stops the whole process tree at the
// step's timeout. Used by verify-gate (tier 1) and by the conductor (tiers 2 and 3).

const {spawn, spawnSync} = require('child_process');
const {matchGlob} = require('./glob.js');
const {DEFAULT_TIMEOUT_MINUTES} = require('./validate-config.js');

const TAIL_LINES = 60;
const TAIL_BYTES = 4096;
const KEEP_BYTES = 64 * 1024; // rolling output buffer per step

// Components whose paths match any of the files, in config order.
function selectComponents(config, files) {
  return Object.entries(config.components || {})
    .filter(([, c]) => files.some((f) => (c.paths || []).some((g) => matchGlob(g, f))))
    .map(([name]) => name);
}

function resolveCmd(step, platform = process.platform) {
  if (platform === 'win32' && Array.isArray(step.windows)) return step.windows;
  if (platform === 'darwin' && Array.isArray(step.macos)) return step.macos;
  return step.cmd;
}

function idSafe(id) {
  return String(id).replace(/[^A-Za-z0-9]/g, '_');
}

// The change name of a story ID: everything before the first `.` (the whole ID without one).
function changeOf(id) {
  const s = String(id);
  const dot = s.indexOf('.');
  return dot < 0 ? s : s.slice(0, dot);
}

function substitute(args, id) {
  if (id === undefined || id === null) return args.slice();
  const values = {id: String(id), id_safe: idSafe(id), change: changeOf(id), change_safe: idSafe(changeOf(id))};
  return args.map((a) => a.replace(/\{(id_safe|id|change_safe|change)\}/g, (m, k) => values[k]));
}

function tailOf(text) {
  let lines = text.replace(/\s+$/, '').split(/\r?\n/);
  if (lines.length > TAIL_LINES) lines = lines.slice(-TAIL_LINES);
  let out = lines.join('\n');
  if (Buffer.byteLength(out) > TAIL_BYTES) out = out.slice(-TAIL_BYTES);
  return out;
}

// cmd.exe quoting for a .cmd/.bat start: every argument in double quotes, embedded quotes
// doubled. % and ! are expanded by cmd even inside quotes, so they are refused.
function cmdLine(args) {
  for (const a of args) {
    if (/[%!]/.test(a)) {
      throw new Error(`argument ${JSON.stringify(a)} contains % or !, which cmd.exe would expand; a .cmd or .bat step cannot pass it safely`);
    }
    if (/[\r\n]/.test(a)) throw new Error(`argument ${JSON.stringify(a)} contains a line break, which a .cmd or .bat step cannot pass`);
  }
  return args.map((a) => `"${a.replace(/"/g, '""')}"`).join(' ');
}

// How to start an argument array on this platform: { file, args, options }.
function launchSpec(cmd, platform = process.platform) {
  if (platform === 'win32' && /\.(cmd|bat)$/i.test(cmd[0])) {
    const comspec = process.env.ComSpec || 'cmd.exe';
    return {file: comspec, args: ['/d', '/s', '/c', `"${cmdLine(cmd)}"`], options: {windowsVerbatimArguments: true}};
  }
  return {file: cmd[0], args: cmd.slice(1), options: {}};
}

function killTree(child, platform = process.platform) {
  if (!child.pid) return;
  try {
    if (platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {stdio: 'ignore', windowsHide: true});
    } else {
      process.kill(-child.pid, 'SIGKILL');
    }
  } catch {
    try {
      child.kill('SIGKILL');
    } catch { /* already gone */
    }
  }
}

// Runs one step. Resolves to { name, ok, code, signal, started, timedOut, tail, cmd }; never rejects.
// started is true once the program was launched (the child's spawn event); a step that could not
// start (missing program, refused argument) has started: false.
function runStep(step, opts = {}) {
  const platform = opts.platform || process.platform;
  const name = step.name || '(unnamed step)';
  const minutes = typeof step.timeout_minutes === 'number' ? step.timeout_minutes : DEFAULT_TIMEOUT_MINUTES;
  return new Promise((resolve) => {
    let cmd;
    let spec;
    try {
      cmd = substitute(resolveCmd(step, platform), opts.id);
      spec = launchSpec(cmd, platform);
    } catch (err) {
      resolve({name, ok: false, code: null, signal: null, started: false, timedOut: false, tail: err.message, cmd});
      return;
    }

    let output = '';
    const keep = (chunk) => {
      output += chunk.toString('utf8');
      if (output.length > KEEP_BYTES) output = output.slice(-KEEP_BYTES);
    };
    let timedOut = false;
    let started = false;
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({name, cmd, timedOut, signal: null, started, ...result});
    };

    let child;
    try {
      child = spawn(spec.file, spec.args, {
        cwd: opts.cwd,
        env: opts.env || process.env,
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: platform !== 'win32',
        windowsHide: true,
        ...spec.options,
      });
    } catch (err) {
      finish({ok: false, code: null, tail: startError(err, cmd)});
      return;
    }
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child, platform);
    }, minutes * 60 * 1000);

    child.on('spawn', () => {
      started = true;
    });
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('error', (err) => finish({ok: false, code: null, tail: startError(err, cmd)}));
    child.on('close', (code, signal) => {
      const tail = tailOf(output);
      if (timedOut) finish({ok: false, code, signal, tail: `${tail}\n(timed out after ${minutes} minute(s))`.trim()});
      else finish({ok: code === 0, code, signal, tail});
    });
  });
}

function startError(err, cmd) {
  if (err && err.code === 'ENOENT') return `command not found: ${cmd[0]}`;
  return `could not start ${cmd ? cmd[0] : 'step'}: ${err && err.message}`;
}

// One step with the optional deadline: each attempt gets min(own timeout, time left). Adds cutOff
// (the deadline, not the step's own timeout, stopped it or kept it from starting).
async function attempt(step, opts) {
  const own = typeof step.timeout_minutes === 'number' ? step.timeout_minutes : DEFAULT_TIMEOUT_MINUTES;
  if (typeof opts.deadline !== 'number') return {...(await runStep(step, opts)), cutOff: false};
  const remaining = (opts.deadline - Date.now()) / 60000;
  if (remaining <= 0) {
    return {
      name: step.name || '(unnamed step)', ok: false, code: null, signal: null, started: false, timedOut: false,
      tail: 'not started: the run deadline was reached', cmd: undefined, cutOff: true,
    };
  }
  const shortened = remaining < own;
  const r = await runStep(shortened ? {...step, timeout_minutes: remaining} : step, opts);
  return {...r, cutOff: shortened && r.timedOut};
}

// Runs steps in order and stops at the first failure. Resolves to { ok, results, failed }.
// Options: rerun (rerun a failed, started step once; adds flaky when the second run passes) and
// deadline (epoch ms; a step stopped or not started because of it gets cutOff: true, no rerun).
// Each result carries attempts (0 when never started) and flaky.
async function runSteps(steps, opts = {}) {
  const results = [];
  for (const step of steps) {
    let r = await attempt(step, opts);
    let attempts = r.started || !r.cutOff ? 1 : 0;
    let flaky = false;
    if (opts.rerun && !r.ok && r.started && !r.cutOff) {
      const second = await attempt(step, opts);
      if (second.started || !second.cutOff) {
        attempts = 2;
        flaky = second.ok;
        r = second;
      } else {
        r = {...r, cutOff: true}; // no time left for the second attempt
      }
    }
    r = {...r, attempts, flaky};
    results.push(r);
    if (!r.ok) return {ok: false, results, failed: r};
  }
  return {ok: true, results, failed: null};
}

module.exports = {
  selectComponents,
  resolveCmd,
  idSafe,
  changeOf,
  substitute,
  tailOf,
  cmdLine,
  launchSpec,
  runStep,
  runSteps
};
