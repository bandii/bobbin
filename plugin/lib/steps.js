'use strict';
// Runs verification steps from bobbin.yaml: picks the platform command, fills in {id} and
// {id_safe}, starts the argument array without a shell, and stops the whole process tree at the
// step's timeout. Used by verify-gate (tier 1) and by the conductor (tiers 2 and 3).

const { spawn, spawnSync } = require('child_process');
const { matchGlob } = require('./glob.js');
const { DEFAULT_TIMEOUT_MINUTES } = require('./validate-config.js');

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

function substitute(args, id) {
  if (id === undefined || id === null) return args.slice();
  const safe = idSafe(id);
  return args.map((a) => a.replace(/\{id_safe\}/g, safe).replace(/\{id\}/g, id));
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
    return { file: comspec, args: ['/d', '/s', '/c', `"${cmdLine(cmd)}"`], options: { windowsVerbatimArguments: true } };
  }
  return { file: cmd[0], args: cmd.slice(1), options: {} };
}

function killTree(child, platform = process.platform) {
  if (!child.pid) return;
  try {
    if (platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    } else {
      process.kill(-child.pid, 'SIGKILL');
    }
  } catch {
    try { child.kill('SIGKILL'); } catch { /* already gone */ }
  }
}

// Runs one step. Resolves to { name, ok, code, timedOut, tail, cmd }; never rejects.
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
      resolve({ name, ok: false, code: null, timedOut: false, tail: err.message, cmd });
      return;
    }

    let output = '';
    const keep = (chunk) => {
      output += chunk.toString('utf8');
      if (output.length > KEEP_BYTES) output = output.slice(-KEEP_BYTES);
    };
    let timedOut = false;
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ name, cmd, timedOut, ...result });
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
      finish({ ok: false, code: null, tail: startError(err, cmd) });
      return;
    }
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child, platform);
    }, minutes * 60 * 1000);

    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('error', (err) => finish({ ok: false, code: null, tail: startError(err, cmd) }));
    child.on('close', (code) => {
      const tail = tailOf(output);
      if (timedOut) finish({ ok: false, code, tail: `${tail}\n(timed out after ${minutes} minute(s))`.trim() });
      else finish({ ok: code === 0, code, tail });
    });
  });
}

function startError(err, cmd) {
  if (err && err.code === 'ENOENT') return `command not found: ${cmd[0]}`;
  return `could not start ${cmd ? cmd[0] : 'step'}: ${err && err.message}`;
}

// Runs steps in order and stops at the first failure. Resolves to { ok, results, failed }.
async function runSteps(steps, opts = {}) {
  const results = [];
  for (const step of steps) {
    const r = await runStep(step, opts);
    results.push(r);
    if (!r.ok) return { ok: false, results, failed: r };
  }
  return { ok: true, results, failed: null };
}

module.exports = { selectComponents, resolveCmd, idSafe, substitute, tailOf, cmdLine, launchSpec, runStep, runSteps };
