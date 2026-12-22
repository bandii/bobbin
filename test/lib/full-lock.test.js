'use strict';

const {test} = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {tryTake, isDead, release, take} = require('../../plugin/lib/full-lock');

function tmpMain() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'full-lock-'));
}

const lockFile = (main) => path.join(main, '.bobbin', 'full.lock');
const NOW = new Date('2026-01-01T10:00:00.000Z');
const alive = {
  kill: () => {
  }
};
const dead = {
  kill: () => {
    throw Object.assign(new Error('no'), {code: 'ESRCH'});
  }
};

function fakeClock(start = NOW) {
  let t = start.getTime();
  return {
    now: () => new Date(t), sleep: async (ms) => {
      t += ms;
    }, advance: (ms) => {
      t += ms;
    }
  };
}

test('@full-run-queue lock-lib: first take succeeds and the file holds pid, change, since, until', () => {
  const main = tmpMain();
  const r = tryTake(main, {change: 'a', pid: 11, minutes: 110, now: NOW}, alive);
  assert.strictEqual(r.ok, true);
  const file = JSON.parse(fs.readFileSync(lockFile(main), 'utf8'));
  assert.strictEqual(file.pid, 11);
  assert.strictEqual(file.change, 'a');
  assert.strictEqual(file.since, NOW.toISOString());
  assert.strictEqual(file.until, new Date(NOW.getTime() + 115 * 60000).toISOString());
  assert.deepStrictEqual(r.holder, file);
});

test('@full-run-queue lock-lib: second take with a live holder fails and names the holder', () => {
  const main = tmpMain();
  tryTake(main, {change: 'a', pid: 11, minutes: 110, now: NOW}, alive);
  const r = tryTake(main, {change: 'b', pid: 22, minutes: 110, now: NOW}, alive);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.holder.pid, 11);
  assert.strictEqual(r.holder.change, 'a');
});

test('@full-run-queue lock-lib: a holder whose process check throws ESRCH is taken over', () => {
  const main = tmpMain();
  tryTake(main, {change: 'a', pid: 11, minutes: 110, now: NOW}, alive);
  const r = tryTake(main, {change: 'b', pid: 22, minutes: 110, now: NOW}, dead);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(JSON.parse(fs.readFileSync(lockFile(main), 'utf8')).pid, 22);
});

test('@full-run-queue lock-lib: EPERM counts as alive', () => {
  const eperm = {
    kill: () => {
      throw Object.assign(new Error('x'), {code: 'EPERM'});
    }
  };
  const holder = {pid: 1, until: new Date(NOW.getTime() + 60000).toISOString()};
  assert.strictEqual(isDead(holder, NOW, eperm), false);
  const main = tmpMain();
  tryTake(main, {change: 'a', pid: 11, minutes: 10, now: NOW}, eperm);
  assert.strictEqual(tryTake(main, {change: 'b', pid: 22, minutes: 10, now: NOW}, eperm).ok, false);
});

test('@full-run-queue lock-lib: a holder past until is taken over', () => {
  const main = tmpMain();
  tryTake(main, {change: 'a', pid: 11, minutes: 10, now: NOW}, alive);
  const later = new Date(NOW.getTime() + 16 * 60000);
  const r = tryTake(main, {change: 'b', pid: 22, minutes: 10, now: later}, alive);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.holder.pid, 22);
});

test('@full-run-queue lock-lib: a damaged lock file is taken over', () => {
  const main = tmpMain();
  tryTake(main, {change: 'a', pid: 11, minutes: 10, now: NOW}, alive);
  fs.writeFileSync(lockFile(main), '{ not json');
  const r = tryTake(main, {change: 'b', pid: 22, minutes: 10, now: NOW}, alive);
  assert.strictEqual(r.ok, true);
  fs.writeFileSync(lockFile(main), '');
  assert.strictEqual(tryTake(main, {change: 'c', pid: 33, minutes: 10, now: NOW}, alive).ok, true);
});

test('@full-run-queue lock-lib: release removes only a lock naming the same pid and since', () => {
  const main = tmpMain();
  const a = tryTake(main, {change: 'a', pid: 11, minutes: 10, now: NOW}, alive).holder;
  assert.strictEqual(release(main, {pid: 11, since: 'other'}), false);
  assert.strictEqual(release(main, {pid: 12, since: a.since}), false);
  assert.ok(fs.existsSync(lockFile(main)));
  assert.strictEqual(release(main, a), true);
  assert.ok(!fs.existsSync(lockFile(main)));
  assert.strictEqual(release(main, a), false);
});

test('@full-run-queue lock-lib: a guard file older than one minute is removed', () => {
  const main = tmpMain();
  tryTake(main, {change: 'a', pid: 11, minutes: 10, now: NOW}, alive);
  const guard = path.join(main, '.bobbin', 'full.lock.takeover');
  fs.writeFileSync(guard, '');
  const old = new Date(Date.now() - 5 * 60000);
  fs.utimesSync(guard, old, old);
  const r = tryTake(main, {change: 'b', pid: 22, minutes: 10, now: new Date()}, dead);
  assert.strictEqual(r.ok, true);
  assert.ok(!fs.existsSync(guard));
});

test('@full-run-queue lock-lib: a fresh guard file blocks a takeover', () => {
  const main = tmpMain();
  tryTake(main, {change: 'a', pid: 11, minutes: 10, now: new Date()}, alive);
  fs.writeFileSync(path.join(main, '.bobbin', 'full.lock.takeover'), '');
  const r = tryTake(main, {change: 'b', pid: 22, minutes: 10, now: new Date()}, dead);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.holder.pid, 11);
});

test('@full-run-queue lock-lib: .bobbin/.gitignore exists after a take', () => {
  const main = tmpMain();
  tryTake(main, {change: 'a', pid: 11, minutes: 10, now: NOW}, alive);
  assert.ok(fs.existsSync(path.join(main, '.bobbin', '.gitignore')));
});

test('@full-run-queue lock-lib: no .tmp file is left after a take or a failed take', () => {
  const main = tmpMain();
  tryTake(main, {change: 'a', pid: 11, minutes: 10, now: NOW}, alive);
  tryTake(main, {change: 'b', pid: 22, minutes: 10, now: NOW}, alive);
  const left = fs.readdirSync(path.join(main, '.bobbin')).filter((f) => f.endsWith('.tmp'));
  assert.deepStrictEqual(left, []);
});

test('@full-run-queue lock-lib: take gets a lock released during the wait', async () => {
  const main = tmpMain();
  const clock = fakeClock();
  const first = tryTake(main, {change: 'a', pid: 11, minutes: 110, now: clock.now()}, alive).holder;
  let sleeps = 0;
  const deps = {
    ...alive,
    now: clock.now,
    sleep: async (ms) => {
      await clock.sleep(ms);
      if (++sleeps === 3) release(main, first);
    },
  };
  const r = await take(main, {change: 'b', pid: 22, minutes: 110}, deps);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.holder.pid, 22);
  assert.ok(r.takenAt instanceof Date);
  assert.strictEqual(sleeps, 3);
});

test('@full-run-queue lock-lib: take returns the holder when still held after the wait', async () => {
  const main = tmpMain();
  const clock = fakeClock();
  tryTake(main, {change: 'a', pid: 11, minutes: 110, now: clock.now()}, alive);
  const r = await take(main, {change: 'b', pid: 22, minutes: 110}, {...alive, now: clock.now, sleep: clock.sleep});
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.holder.pid, 11);
  assert.ok(clock.now().getTime() - NOW.getTime() <= 5 * 60000);
});

test('@full-run-queue lock-lib: waitMinutes 0 tries once', async () => {
  const main = tmpMain();
  const clock = fakeClock();
  tryTake(main, {change: 'a', pid: 11, minutes: 110, now: clock.now()}, alive);
  let sleeps = 0;
  const deps = {
    ...alive, now: clock.now, sleep: async () => {
      sleeps++;
    }
  };
  const r = await take(main, {change: 'b', pid: 22, minutes: 110, waitMinutes: 0}, deps);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(sleeps, 0);
});

test('@full-run-queue lock-lib: two takes on the same dead lock give exactly one ok', async () => {
  const main = tmpMain();
  const clock = fakeClock();
  tryTake(main, {change: 'a', pid: 11, minutes: 10, now: clock.now()}, alive);
  const alivePids = new Set();
  const deps = {
    now: clock.now,
    sleep: clock.sleep,
    kill: (pid) => {
      if (pid === 11 || !alivePids.has(pid)) {
        if (pid === 11) throw Object.assign(new Error('no'), {code: 'ESRCH'});
      }
    },
  };
  const results = await Promise.all([
    take(main, {change: 'b', pid: 22, minutes: 10, waitMinutes: 0}, deps),
    take(main, {change: 'c', pid: 33, minutes: 10, waitMinutes: 0}, deps),
  ]);
  assert.strictEqual(results.filter((r) => r.ok).length, 1);
});
