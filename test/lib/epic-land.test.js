'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const {land, exitCode, defaultDeps} = require('../../plugin/lib/epic-land.js');

const MAIN = path.resolve('/repo');
const ARGS = {cwd: MAIN, change: 'demo', story: 'demo.a', message: 'feat(demo): a'};
const START = 1000000;
const MINUTE = 60000;

// Fakes with a clock that tier 2 moves forward by `tier2Minutes`.
function fakes({tier2Minutes = 3, full = [{name: 'all', timeout_minutes: 15}], ...over} = {}) {
  let clock = START;
  const calls = [];
  const args = {};
  const step = (name, result) => (...a) => {
    calls.push(name);
    args[name] = a;
    return result;
  };
  const deps = {
    mainCheckout: () => MAIN,
    loadConfig: () => ({ok: true, config: {components: {}, full}}),
    now: () => clock,
    integrate: step('integrate', {ok: true, id: 'demo.a'}),
    runTier2: (...a) => {
      clock += tier2Minutes * MINUTE;
      return step('tier2', Promise.resolve({tier: 'component', ok: true, steps: []}))(...a);
    },
    merge: step('merge', {ok: true, tip: 'abc'}),
    runTier3: step('tier3', Promise.resolve({tier: 'full', ok: true, waiting: false, steps: []})),
    ...over,
  };
  return {deps, calls, args, step};
}

test('@epic-land all steps pass', async () => {
  const {deps, calls, args} = fakes();
  const r = await land(ARGS, deps);
  assert.deepEqual(calls, ['integrate', 'tier2', 'merge', 'tier3']);
  assert.equal(r.landing, true);
  assert.equal(r.story, 'demo.a');
  assert.equal(r.change, 'demo');
  assert.equal(r.ok, true);
  assert.equal(r.stage, null);
  assert.equal(r.error, null);
  assert.equal(r.merged, true);
  assert.equal(r.ms, 3 * MINUTE);
  assert.equal(r.integrate.ok, true);
  assert.equal(r.component.tier, 'component');
  assert.equal(r.merge.tip, 'abc');
  assert.equal(r.full.tier, 'full');
  assert.equal(exitCode(r), 0);
  assert.deepEqual(args.integrate, [MAIN, 'demo', 'demo.a', {message: 'feat(demo): a'}]);
  assert.deepEqual(args.tier2, [{cwd: MAIN, story: 'demo.a', change: 'demo', deadline: START + 110 * MINUTE}]);
  assert.deepEqual(args.merge, [MAIN, 'demo', 'demo.a']);
});

test('@epic-land integrate stage paths stops before tier 2', async () => {
  const {deps, calls} = fakes({integrate: () => ({ok: false, stage: 'paths', files: ['x']})});
  const r = await land(ARGS, deps);
  assert.deepEqual(calls, []);
  assert.equal(r.stage, 'paths');
  assert.equal(r.ok, false);
  assert.equal(r.merged, false);
  assert.equal(r.component, null);
  assert.deepEqual(r.integrate.files, ['x']);
  assert.equal(exitCode(r), 1);
});

test('@epic-land an integrate error is an error of the call, exit 2', async () => {
  const {deps, calls} = fakes({integrate: () => ({ok: false, error: 'no worktree'})});
  const r = await land(ARGS, deps);
  assert.deepEqual(calls, []);
  assert.equal(r.error, 'no worktree');
  assert.equal(r.stage, null);
  assert.equal(exitCode(r), 2);
});

test('@epic-land tier 2 failure stops before merge', async () => {
  const {deps, calls} = fakes({runTier2: async () => ({ok: false, failed: {name: 'unit'}})});
  const r = await land(ARGS, deps);
  assert.deepEqual(calls, ['integrate']);
  assert.equal(r.stage, 'component');
  assert.equal(r.merged, false);
  assert.equal(r.component.failed.name, 'unit');
  assert.equal(r.merge, null);
  assert.equal(r.full, null);
  assert.equal(exitCode(r), 1);
});

test('@epic-land merge failure stops before tier 3', async () => {
  const {deps, calls} = fakes({merge: () => ({ok: false, stage: 'not-ready'})});
  const r = await land(ARGS, deps);
  assert.deepEqual(calls, ['integrate', 'tier2']);
  assert.equal(r.stage, 'merge');
  assert.equal(r.merged, false);
  assert.equal(r.merge.stage, 'not-ready');
  assert.equal(r.full, null);
  assert.equal(exitCode(r), 1);
});

test('@epic-land tier 3 failure reports stage full and merged true', async () => {
  const {deps} = fakes({runTier3: async () => ({ok: false, waiting: false, failed: {name: 'all'}})});
  const r = await land(ARGS, deps);
  assert.equal(r.stage, 'full');
  assert.equal(r.ok, false);
  assert.equal(r.merged, true);
  assert.equal(r.full.failed.name, 'all');
  assert.equal(exitCode(r), 1);
});

test('@epic-land taken lock reports full-waiting', async () => {
  const holder = {change: 'other'};
  const {deps} = fakes({runTier3: async () => ({ok: false, waiting: true, holder})});
  const r = await land(ARGS, deps);
  assert.equal(r.stage, 'full-waiting');
  assert.equal(r.merged, true);
  assert.deepEqual(r.full.holder, holder);
  assert.equal(exitCode(r), 3);
});

test('@epic-land too little time left defers tier 3', async () => {
  const {deps, calls} = fakes({tier2Minutes: 100});
  const r = await land({...ARGS, minutes: 110, waitMinutes: 5}, deps);
  assert.deepEqual(calls, ['integrate', 'tier2', 'merge']);
  assert.equal(r.stage, 'full-deferred');
  assert.equal(r.ok, false);
  assert.equal(r.merged, true);
  assert.equal(r.full, null);
  assert.equal(exitCode(r), 3);
});

test('@epic-land enough time left runs tier 3 with the rest of the limit', async () => {
  const {deps, args} = fakes({tier2Minutes: 3});
  const r = await land({...ARGS, minutes: 110, waitMinutes: 5}, deps);
  assert.equal(r.ok, true);
  assert.deepEqual(args.tier3, [{cwd: MAIN, change: 'demo', minutes: 102, waitMinutes: 5}]);
});

test('@epic-land a full step without timeout_minutes counts 10 minutes', async () => {
  const full = [{name: 'a'}, {name: 'b'}];
  const fits = fakes({tier2Minutes: 85, full});
  assert.equal((await land(ARGS, fits.deps)).stage, null);
  const tooLate = fakes({tier2Minutes: 86, full});
  assert.equal((await land(ARGS, tooLate.deps)).stage, 'full-deferred');
});

test('@epic-land defaultDeps uses the real helpers', () => {
  const d = defaultDeps();
  for (const k of ['mainCheckout', 'loadConfig', 'integrate', 'merge', 'runTier2', 'runTier3', 'now']) {
    assert.equal(typeof d[k], 'function', k);
  }
});
