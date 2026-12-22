'use strict';
// Tier 2 (component, per story before merge) and tier 3 (full, per epic after a merge) runs.
// `runTier2` / `runTier3` return the result object of the tier script (design: "Result and exit
// code"). All I/O goes through `deps`, so tests can replace any part of it; `defaultDeps()` uses
// the real repository. Tier 3 takes the full-run lock (full-lock.js) and starts its deadline there.
// Behavior: openspec/changes/tiers/specs/verification-tiers/spec.md.

const fs = require('fs');
const path = require('path');
const gitLib = require('./git.js');
const gate = require('./gate.js');
const steps = require('./steps.js');
const fullLock = require('./full-lock.js');
const {DIR} = require('./bobbin-dir.js');

// Owning components plus every component that directly depends on one of them, in config order.
function tier2Components(config, files) {
  const owners = new Set(steps.selectComponents(config, files));
  return Object.entries(config.components || {})
    .filter(([name, c]) => owners.has(name) || (c.depends_on || []).some((d) => owners.has(d)))
    .map(([name]) => name);
}

function defaultDeps() {
  return {
    mainCheckout: gitLib.mainCheckout,
    loadConfig: gate.loadGateConfig,
    exists: (p) => fs.existsSync(p),
    changedFiles: gitLib.changedFiles,
    diffFiles: gitLib.diffFiles,
    isMerged: gitLib.isMerged,
    runSteps: steps.runSteps,
    takeLock: fullLock.take,
    releaseLock: fullLock.release,
    platform: process.platform,
    now: Date.now,
  };
}

function base(tier, story, change) {
  return {
    tier,
    story,
    change,
    ok: false,
    error: null,
    waiting: false,
    cutOff: false,
    components: [],
    files: 0,
    steps: [],
    failed: null,
    flaky: []
  };
}

function errorResult(result, message) {
  return {...result, ok: false, error: message};
}

// Runs a list of { component, step } entries and fills in the result. `ms` is the time the steps ran.
async function execute(result, list, deps, opts) {
  if (list.length === 0) return {...result, ok: true, ms: 0};
  const from = deps.now();
  const run = await deps.runSteps(list.map((e) => e.step), {rerun: true, ...opts, platform: deps.platform});
  const ms = deps.now() - from;
  const out = run.results.map((r, i) => ({
    component: list[i].component,
    name: r.name,
    ok: r.ok,
    code: r.code === undefined ? null : r.code,
    attempts: r.attempts === undefined ? 1 : r.attempts,
    flaky: Boolean(r.flaky),
  }));
  const flaky = out.filter((s) => s.flaky).map((s) => ({component: s.component, name: s.name}));
  if (run.ok) return {...result, ok: true, steps: out, flaky, ms};
  const f = run.failed;
  const at = run.results.length - 1;
  return {
    ...result,
    ok: false,
    cutOff: Boolean(f.cutOff),
    steps: out,
    failed: {
      component: list[at].component,
      name: f.name,
      code: f.code === undefined ? null : f.code,
      timedOut: Boolean(f.timedOut),
      tail: f.tail || ''
    },
    flaky,
    ms,
  };
}

// Tier 2: component steps of the story's components in the story worktree.
// args: { cwd, story, change, deadline? }
async function runTier2(args, overrides = {}) {
  const deps = {...defaultDeps(), ...overrides};
  const result = base('component', args.story, args.change);
  try {
    const main = deps.mainCheckout(args.cwd || process.cwd());
    const cfg = deps.loadConfig(main);
    if (!cfg.ok) return errorResult(result, cfg.message);
    const config = cfg.config;

    const worktree = path.join(main, DIR, 'worktrees', args.story);
    if (!deps.exists(worktree)) return errorResult(result, `story worktree not found: ${worktree}`);

    const dirty = deps.changedFiles(worktree);
    if (dirty.length) {
      return errorResult(result, `story ${args.story} has uncommitted changes in ${worktree}; commit them first: ${dirty.join(', ')}`);
    }
    const epic = `bobbin/${args.change}`;
    if (!deps.isMerged(epic, worktree)) return errorResult(result, `story ${args.story} is not rebased on ${epic}`);

    const files = deps.diffFiles(worktree, epic);
    const components = tier2Components(config, files);
    const list = components.flatMap((name) => (config.components[name].component || []).map((step) => ({
      component: name,
      step
    })));
    const withInfo = {...result, components, files: files.length};
    return await execute(withInfo, list, deps, {cwd: worktree, id: args.story, deadline: args.deadline});
  } catch (err) {
    return errorResult(result, err.message);
  }
}

// Tier 3: the `full` steps in the epic worktree, run only while holding the full-run lock.
// args: { cwd, change, minutes?, waitMinutes? }. The deadline is the time the lock was taken plus
// `minutes`. When the lock stays taken, the result has `waiting: true` and the holder.
async function runTier3(args, overrides = {}) {
  const deps = {...defaultDeps(), ...overrides};
  const result = {...base('full', null, args.change), files: null};
  const minutes = args.minutes === undefined ? 110 : args.minutes;
  let main = null;
  let taken = null;
  try {
    main = deps.mainCheckout(args.cwd || process.cwd());
    const cfg = deps.loadConfig(main);
    if (!cfg.ok) return errorResult(result, cfg.message);

    const worktree = path.join(main, DIR, 'epics', args.change);
    if (!deps.exists(worktree)) return errorResult(result, `epic worktree not found: ${worktree}`);

    const got = await deps.takeLock(main, {
      change: args.change,
      pid: process.pid,
      minutes,
      waitMinutes: args.waitMinutes
    });
    if (!got.ok) return {...result, waiting: true, holder: got.holder || null};
    taken = got;

    const takenMs = got.takenAt instanceof Date ? got.takenAt.getTime() : new Date(got.takenAt).getTime();
    const list = (cfg.config.full || []).map((step) => ({component: null, step}));
    return await execute(result, list, deps, {cwd: worktree, id: args.change, deadline: takenMs + minutes * 60000});
  } catch (err) {
    return errorResult(result, err.message);
  } finally {
    if (taken) {
      try {
        deps.releaseLock(main, taken.holder);
      } catch {
        // a failed release must not hide the result
      }
    }
  }
}

// 0 passed, 1 a step failed or was cut off, 2 the run could not start, 3 waiting for the lock.
function exitCode(result) {
  if (result.error) return 2;
  if (result.waiting) return 3;
  return result.ok ? 0 : 1;
}

module.exports = {tier2Components, runTier2, runTier3, defaultDeps, exitCode};
