'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const {tier2Components, runTier2, runTier3, defaultDeps, exitCode} = require('../../plugin/lib/tiers.js');

const step = (name) => ({name, cmd: ['x', name]});
const config = {
  components: {
    web: {paths: ['web/**'], depends_on: ['api'], component: [step('web-test')]},
    api: {paths: ['api/**'], depends_on: ['core'], component: [step('api-test')]},
    core: {paths: ['core/**'], component: [step('core-test')]},
    docs: {paths: ['docs/**'], component: []},
  },
  full: [step('full-a'), step('full-b')],
};

test('@tiers a dependent component runs with its dependency', () => {
  const c = {components: {core: {paths: ['core/**']}, api: {paths: ['api/**'], depends_on: ['core']}}};
  assert.deepEqual(tier2Components(c, ['core/x.js']), ['core', 'api']);
  assert.deepEqual(tier2Components(c, ['api/x.js']), ['api']);
});

test('@tiers an indirect dependent is left to tier 3', () => {
  assert.deepEqual(tier2Components(config, ['core/a.js']), ['api', 'core']);
});

test('@tiers a moved file selects both owners', () => {
  const c = {components: {core: {paths: ['core/**']}, api: {paths: ['api/**']}}};
  assert.deepEqual(tier2Components(c, ['core/m.js', 'api/m.js']), ['core', 'api']);
});

test('@tiers order follows the config even when the dependent is listed first', () => {
  const c = {components: {api: {paths: ['api/**'], depends_on: ['core']}, core: {paths: ['core/**']}}};
  assert.deepEqual(tier2Components(c, ['core/a.js']), ['api', 'core']);
});

const MAIN = path.resolve('/repo');
const STORY_WT = path.join(MAIN, '.bobbin', 'worktrees', 'demo.a');
const EPIC_WT = path.join(MAIN, '.bobbin', 'epics', 'demo');

const TAKEN_AT = new Date('2026-01-01T10:00:00Z');
const HOLDER = {pid: 1, change: 'demo', since: TAKEN_AT.toISOString()};

function stubs(over = {}) {
  const calls = {runSteps: [], loadConfig: [], isMerged: [], diffFiles: [], takeLock: [], releaseLock: []};
  const deps = {
    mainCheckout: () => MAIN,
    loadConfig: (m) => {
      calls.loadConfig.push(m);
      return {ok: true, config};
    },
    exists: () => true,
    changedFiles: () => [],
    diffFiles: (wt, b) => {
      calls.diffFiles.push([wt, b]);
      return ['core/a.js'];
    },
    isMerged: (b, wt) => {
      calls.isMerged.push([b, wt]);
      return true;
    },
    runSteps: async (list, opts) => {
      calls.runSteps.push({list, opts});
      return {
        ok: true, failed: null,
        results: list.map((s) => ({name: s.name, ok: true, code: 0, attempts: 1, flaky: false})),
      };
    },
    takeLock: async (m, o) => {
      calls.takeLock.push([m, o]);
      return {ok: true, holder: HOLDER, takenAt: TAKEN_AT};
    },
    releaseLock: (m, h) => {
      calls.releaseLock.push([m, h]);
      return true;
    },
    platform: 'linux',
    ...over,
  };
  return {deps, calls};
}

test('@tiers tier 2 runs core then api in the story worktree with rerun', async () => {
  const {deps, calls} = stubs();
  const r = await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo', deadline: 123}, deps);
  assert.equal(r.ok, true);
  assert.equal(r.error, null);
  assert.equal(r.tier, 'component');
  assert.equal(r.story, 'demo.a');
  assert.equal(r.change, 'demo');
  assert.deepEqual(r.components, ['api', 'core']);
  assert.equal(r.files, 1);
  assert.deepEqual(r.steps.map((s) => [s.component, s.name, s.attempts]), [['api', 'api-test', 1], ['core', 'core-test', 1]]);
  assert.equal(exitCode(r), 0);
  assert.equal(calls.runSteps.length, 1);
  const {opts} = calls.runSteps[0];
  assert.equal(opts.rerun, true);
  assert.equal(opts.deadline, 123);
  assert.equal(opts.id, 'demo.a');
  assert.equal(opts.cwd, STORY_WT);
  assert.deepEqual(calls.diffFiles, [[STORY_WT, 'bobbin/demo']]);
});

test('@tiers dependent breakage fails the run and names the api step', async () => {
  const {deps} = stubs({
    diffFiles: () => ['core/a.js'],
    runSteps: async (list) => {
      const results = [
        {name: 'api-test', ok: false, code: 1, attempts: 2, flaky: false, timedOut: false, tail: 'boom'},
      ];
      return {ok: false, results, failed: results[0]};
    },
  });
  const r = await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo'}, deps);
  assert.equal(r.ok, false);
  assert.equal(r.error, null);
  assert.equal(r.cutOff, false);
  assert.deepEqual(r.failed, {component: 'api', name: 'api-test', code: 1, timedOut: false, tail: 'boom'});
  assert.equal(r.steps[0].attempts, 2);
  assert.equal(exitCode(r), 1);
});

test('@tiers a cut-off step is reported as cut off', async () => {
  const {deps} = stubs({
    runSteps: async () => {
      const results = [{
        name: 'api-test',
        ok: false,
        code: null,
        attempts: 1,
        flaky: false,
        timedOut: true,
        cutOff: true,
        tail: 'late'
      }];
      return {ok: false, results, failed: results[0]};
    },
  });
  const r = await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo'}, deps);
  assert.equal(r.cutOff, true);
  assert.equal(r.failed.timedOut, true);
  assert.equal(exitCode(r), 1);
});

test('@tiers a story not rebased is an error and no step runs', async () => {
  const {deps, calls} = stubs({isMerged: () => false});
  const r = await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo'}, deps);
  assert.match(r.error, /story demo\.a is not rebased on bobbin\/demo/);
  assert.equal(r.ok, false);
  assert.equal(calls.runSteps.length, 0);
  assert.equal(exitCode(r), 2);
});

test('@tiers nothing to run passes with no steps', async () => {
  const {deps, calls} = stubs({diffFiles: () => ['docs/readme.md']});
  const r = await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo'}, deps);
  assert.equal(r.ok, true);
  assert.deepEqual(r.steps, []);
  assert.deepEqual(r.components, ['docs']);
  assert.equal(calls.runSteps.length, 0);
  assert.equal(exitCode(r), 0);
});

test('@tiers the config is loaded from the main checkout only', async () => {
  const {deps, calls} = stubs();
  await runTier2({cwd: STORY_WT, story: 'demo.a', change: 'demo'}, deps);
  assert.deepEqual(calls.loadConfig, [MAIN]);
});

test('@tiers a missing epic worktree is an error naming the path', async () => {
  const {deps, calls} = stubs({exists: () => false});
  const r = await runTier3({cwd: MAIN, change: 'demo'}, deps);
  assert.ok(r.error.includes(EPIC_WT), r.error);
  assert.equal(calls.runSteps.length, 0);
  assert.equal(exitCode(r), 2);
  const r2 = await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo'}, deps);
  assert.ok(r2.error.includes(STORY_WT), r2.error);
});

test('@tiers a dirty story worktree is an error naming the files', async () => {
  const {deps, calls} = stubs({changedFiles: () => ['core/a.js', 'x.txt']});
  const r = await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo'}, deps);
  assert.match(r.error, /uncommitted/);
  assert.match(r.error, /core\/a\.js, x\.txt/);
  assert.equal(calls.runSteps.length, 0);
});

test('@tiers an invalid config is an error', async () => {
  const {deps, calls} = stubs({loadConfig: () => ({ok: false, message: 'bobbin.yaml is invalid'})});
  const r = await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo'}, deps);
  assert.equal(r.error, 'bobbin.yaml is invalid');
  assert.equal(calls.runSteps.length, 0);
  assert.equal(exitCode(r), 2);
});

test('@tiers a thrown git error becomes an error result', async () => {
  const {deps} = stubs({
    isMerged: () => {
      throw new Error('git merge-base failed: unknown branch');
    }
  });
  const r = await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo'}, deps);
  assert.match(r.error, /unknown branch/);
});

test('@tiers a flaky step is listed in flaky', async () => {
  const {deps} = stubs({
    diffFiles: () => ['core/a.js'],
    runSteps: async (list) => ({
      ok: true, failed: null,
      results: list.map((s, i) => ({name: s.name, ok: true, code: 0, attempts: i === 0 ? 2 : 1, flaky: i === 0})),
    }),
  });
  const r = await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo'}, deps);
  assert.equal(r.ok, true);
  assert.deepEqual(r.flaky, [{component: 'api', name: 'api-test'}]);
  assert.equal(r.steps[0].flaky, true);
});

test('@tiers @full-run-queue tier 3 runs config.full in the epic worktree with component null', async () => {
  const {deps, calls} = stubs();
  const r = await runTier3({cwd: MAIN, change: 'demo', minutes: 5, waitMinutes: 2}, deps);
  assert.equal(r.ok, true);
  assert.equal(r.tier, 'full');
  assert.equal(r.change, 'demo');
  assert.deepEqual(r.steps.map((s) => [s.component, s.name]), [[null, 'full-a'], [null, 'full-b']]);
  assert.equal(calls.runSteps[0].opts.cwd, EPIC_WT);
  assert.equal(calls.runSteps[0].opts.rerun, true);
  assert.equal(calls.runSteps[0].opts.deadline, TAKEN_AT.getTime() + 5 * 60000);
  assert.equal(calls.isMerged.length, 0);
  assert.equal(r.waiting, false);
  assert.equal(calls.takeLock.length, 1);
  assert.equal(calls.takeLock[0][0], MAIN);
  assert.equal(calls.takeLock[0][1].change, 'demo');
  assert.equal(calls.takeLock[0][1].minutes, 5);
  assert.equal(calls.takeLock[0][1].waitMinutes, 2);
  assert.deepEqual(calls.releaseLock, [[MAIN, HOLDER]]);
});

test('@full-run-queue a taken lock gives a waiting result with the holder, exit 3 and no steps', async () => {
  const other = {pid: 9, change: 'other', since: 'x'};
  const {deps, calls} = stubs({takeLock: async () => ({ok: false, holder: other})});
  const r = await runTier3({cwd: MAIN, change: 'demo', minutes: 5}, deps);
  assert.equal(r.waiting, true);
  assert.equal(r.ok, false);
  assert.equal(r.error, null);
  assert.deepEqual(r.holder, other);
  assert.deepEqual(r.steps, []);
  assert.equal(calls.runSteps.length, 0);
  assert.equal(calls.releaseLock.length, 0);
  assert.equal(exitCode(r), 3);
});

test('@full-run-queue a failed step still releases the lock', async () => {
  const {deps, calls} = stubs({
    runSteps: async (list) => ({
      ok: false,
      failed: {name: list[0].name, code: 1, tail: 'red'},
      results: [{name: list[0].name, ok: false, code: 1, attempts: 2, flaky: false}],
    }),
  });
  const r = await runTier3({cwd: MAIN, change: 'demo', minutes: 5}, deps);
  assert.equal(r.ok, false);
  assert.equal(exitCode(r), 1);
  assert.deepEqual(calls.releaseLock, [[MAIN, HOLDER]]);
});

test('@full-run-queue a missing epic worktree never calls takeLock', async () => {
  const {deps, calls} = stubs({exists: () => false});
  const r = await runTier3({cwd: MAIN, change: 'demo'}, deps);
  assert.equal(exitCode(r), 2);
  assert.equal(calls.takeLock.length, 0);
  assert.equal(calls.releaseLock.length, 0);
});

test('@full-run-queue a thrown error after the take still releases the lock', async () => {
  const {deps, calls} = stubs({
    runSteps: async () => {
      throw new Error('boom');
    }
  });
  const r = await runTier3({cwd: MAIN, change: 'demo', minutes: 5}, deps);
  assert.equal(r.error, 'boom');
  assert.equal(exitCode(r), 2);
  assert.deepEqual(calls.releaseLock, [[MAIN, HOLDER]]);
});

test('@full-run-queue tier 2 never calls takeLock and has waiting false', async () => {
  const {deps, calls} = stubs();
  const r = await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo'}, deps);
  assert.equal(r.ok, true);
  assert.equal(r.waiting, false);
  assert.equal(calls.takeLock.length, 0);
});

test('@tiers tier 3 with no full steps passes with no steps', async () => {
  const {deps} = stubs({loadConfig: () => ({ok: true, config: {components: {}, full: []}})});
  const r = await runTier3({cwd: MAIN, change: 'demo'}, deps);
  assert.equal(r.ok, true);
  assert.deepEqual(r.steps, []);
});

test('@epic-land tier 2 result holds its run time', async () => {
  let clock = 5000;
  const {deps} = stubs({
    now: () => clock,
    runSteps: async (list) => {
      clock += 4000;
      return {ok: true, failed: null, results: list.map((s) => ({name: s.name, ok: true, code: 0}))};
    },
  });
  const r = await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo'}, deps);
  assert.equal(r.ms, 4000);

  const none = stubs({now: () => clock, diffFiles: () => ['docs/readme.md']});
  assert.equal((await runTier2({cwd: MAIN, story: 'demo.a', change: 'demo'}, none.deps)).ms, 0);
});

test('@epic-land tier 3 time leaves out the lock wait', async () => {
  let clock = 5000;
  const {deps} = stubs({
    now: () => clock,
    takeLock: async () => {
      clock += 60000; // the wait for the lock
      return {ok: true, holder: HOLDER, takenAt: TAKEN_AT};
    },
    runSteps: async (list) => {
      clock += 7000;
      const results = [{name: list[0].name, ok: false, code: 1}];
      return {ok: false, results, failed: results[0]};
    },
  });
  const r = await runTier3({cwd: MAIN, change: 'demo'}, deps);
  assert.equal(r.ok, false);
  assert.equal(r.ms, 7000);
});

test('@tiers defaultDeps uses the real helpers', () => {
  const d = defaultDeps();
  for (const k of ['mainCheckout', 'loadConfig', 'exists', 'changedFiles', 'diffFiles', 'isMerged', 'runSteps', 'takeLock', 'releaseLock']) {
    assert.equal(typeof d[k], 'function', k);
  }
});
