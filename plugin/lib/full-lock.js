'use strict';
// The full-run lock: .bobbin/full.lock in the main checkout. At most one tier 3 run per clone
// runs steps at a time. The file is created complete (temp file + hard link), so a reader never
// sees a half written lock. A dead holder is taken over through a short-lived guard file.

const fs = require('fs');
const path = require('path');
const {ensureBobbinDir} = require('./bobbin-dir');

const LOCK = 'full.lock';
const GUARD = 'full.lock.takeover';
const GRACE_MINUTES = 5;
const GUARD_MAX_AGE_MS = 60 * 1000;
const DEFAULT_WAIT_MINUTES = 5;
const DEFAULT_POLL_MS = 5000;

const realDeps = {
  kill: (pid) => process.kill(pid, 0),
  now: () => new Date(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

function withDeps(deps) {
  return {...realDeps, ...(deps || {})};
}

function toMs(value) {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

function lockPath(main) {
  return path.join(ensureBobbinDir(main), LOCK);
}

function readHolder(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return {missing: true};
    throw err;
  }
  try {
    const holder = JSON.parse(text);
    if (holder && typeof holder === 'object' && !Array.isArray(holder)) return {holder};
  } catch {
    // damaged file: fall through
  }
  return {holder: null};
}

function isDead(holder, now, deps) {
  const d = withDeps(deps);
  if (!holder || typeof holder !== 'object') return true;
  const nowMs = toMs(now === undefined ? d.now() : now);
  const until = toMs(holder.until);
  if (!Number.isFinite(until) || nowMs > until) return true;
  if (!Number.isInteger(holder.pid)) return true;
  try {
    d.kill(holder.pid);
  } catch (err) {
    if (err && err.code === 'ESRCH') return true;
    // EPERM (or anything else) means the process runs
  }
  return false;
}

function sameHolder(a, b) {
  return a && b && a.pid === b.pid && a.since === b.since;
}

function removeQuiet(file) {
  try {
    fs.unlinkSync(file);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

// Try to create the lock file complete. Returns true when this call created it.
function link(dir, file, holder) {
  const tmp = path.join(dir, `${LOCK}.${holder.pid}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(holder));
  try {
    fs.linkSync(tmp, file);
    return true;
  } catch (err) {
    if (err.code === 'EEXIST') return false;
    throw err;
  } finally {
    removeQuiet(tmp);
  }
}

function tryTake(main, opts, deps) {
  const d = withDeps(deps);
  const {change, pid, minutes} = opts;
  const nowMs = toMs(opts.now === undefined ? d.now() : opts.now);
  const dir = ensureBobbinDir(main);
  const file = path.join(dir, LOCK);
  const guard = path.join(dir, GUARD);
  const mine = {
    pid,
    change,
    since: new Date(nowMs).toISOString(),
    until: new Date(nowMs + (minutes + GRACE_MINUTES) * 60 * 1000).toISOString(),
  };

  if (link(dir, file, mine)) return {ok: true, holder: mine};

  const current = readHolder(file);
  if (current.missing) {
    // Released between our two calls: one more try.
    return link(dir, file, mine) ? {ok: true, holder: mine} : {ok: false, holder: readHolder(file).holder};
  }
  if (!isDead(current.holder, nowMs, d)) return {ok: false, holder: current.holder};

  // Takeover through the guard file.
  try {
    const age = nowMs - fs.statSync(guard).mtimeMs;
    if (Math.abs(age) > GUARD_MAX_AGE_MS) removeQuiet(guard);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  let fd;
  try {
    fd = fs.openSync(guard, 'wx');
  } catch (err) {
    if (err.code === 'EEXIST') return {ok: false, holder: current.holder};
    throw err;
  }
  try {
    const again = readHolder(file);
    if (!again.missing && (again.holder === null ? current.holder === null : sameHolder(again.holder, current.holder))) {
      removeQuiet(file);
    }
  } finally {
    fs.closeSync(fd);
    removeQuiet(guard);
  }
  if (link(dir, file, mine)) return {ok: true, holder: mine};
  return {ok: false, holder: readHolder(file).holder};
}

function release(main, holder) {
  const file = lockPath(main);
  const current = readHolder(file);
  if (current.missing || !current.holder) return false;
  if (!sameHolder(current.holder, holder)) return false;
  removeQuiet(file);
  return true;
}

async function take(main, opts, deps) {
  const d = withDeps(deps);
  const waitMinutes = opts.waitMinutes === undefined ? DEFAULT_WAIT_MINUTES : opts.waitMinutes;
  const pollMs = opts.pollMs === undefined ? DEFAULT_POLL_MS : opts.pollMs;
  const limit = toMs(d.now()) + waitMinutes * 60 * 1000;
  for (; ;) {
    const takenAt = d.now();
    const got = tryTake(main, {change: opts.change, pid: opts.pid, minutes: opts.minutes, now: takenAt}, d);
    if (got.ok) return {ok: true, holder: got.holder, takenAt};
    if (toMs(d.now()) + pollMs > limit) return {ok: false, holder: got.holder};
    await d.sleep(pollMs);
  }
}

module.exports = {LOCK, GUARD, tryTake, isDead, release, take};
