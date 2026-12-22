'use strict';
// Lands one story in one call: integrate, tier 2, merge, time check, tier 3. It stops at the first
// problem and returns the result object of `tier.js land`. All I/O goes through `overrides`; the
// defaults use the real repository. Behavior: openspec/specs/epic-execution/spec.md ("Landing in one call").

const gitLib = require('./git.js');
const gate = require('./gate.js');
const merger = require('./epic-merge.js');
const tiers = require('./tiers.js');
const {DEFAULT_TIMEOUT_MINUTES} = require('./validate-config.js');

const MINUTE = 60000;

function defaultDeps() {
  return {
    mainCheckout: gitLib.mainCheckout,
    loadConfig: gate.loadGateConfig,
    integrate: merger.integrate,
    merge: merger.merge,
    runTier2: tiers.runTier2,
    runTier3: tiers.runTier3,
    now: Date.now,
  };
}

// The minutes the `full` steps may take: the sum of their timeouts. 0 when the config cannot be
// read; runTier3 then reports that error itself.
function fullMinutes(cfg) {
  if (!cfg.ok) return 0;
  return (cfg.config.full || []).reduce((sum, step) => sum
    + (typeof step.timeout_minutes === 'number' ? step.timeout_minutes : DEFAULT_TIMEOUT_MINUTES), 0);
}

// args: { cwd, change, story, message, minutes?, waitMinutes? }. `minutes` limits the whole call.
// `error` is set only when the call stopped before anything changed. An error of a later step
// stays in that step's result, and `stage` names the step.
async function land(args, overrides = {}) {
  const deps = {...defaultDeps(), ...overrides};
  const {change, story, message} = args;
  const minutes = args.minutes === undefined ? 110 : args.minutes;
  const waitMinutes = args.waitMinutes === undefined ? 5 : args.waitMinutes;
  const start = deps.now();
  const result = {
    landing: true, story, change, ok: false, stage: null, error: null, merged: false, ms: 0,
    integrate: null, component: null, merge: null, full: null,
  };
  const end = (extra) => ({...result, ...extra, ms: deps.now() - start});

  try {
    const cwd = args.cwd || process.cwd();
    const deadline = start + minutes * MINUTE;
    const main = deps.mainCheckout(cwd);

    result.integrate = deps.integrate(main, change, story, {message});
    if (!result.integrate.ok) {
      const {stage, error} = result.integrate;
      return end(error ? {error} : {stage});
    }

    result.component = await deps.runTier2({cwd, story, change, deadline});
    if (!result.component.ok) return end({stage: 'component'});

    result.merge = deps.merge(main, change, story);
    if (!result.merge.ok) return end({stage: 'merge'});
    result.merged = true;

    // Tier 3 starts only when the lock wait and every `full` step still fit in the time limit.
    const needed = waitMinutes + fullMinutes(deps.loadConfig(main));
    const left = (deadline - deps.now()) / MINUTE;
    if (left < needed) return end({stage: 'full-deferred'});

    result.full = await deps.runTier3({cwd, change, minutes: left - waitMinutes, waitMinutes});
    if (result.full.waiting) return end({stage: 'full-waiting'});
    if (!result.full.ok) return end({stage: 'full'});
    return end({ok: true});
  } catch (err) {
    // After the merge the conductor can still run tier 3 on its own.
    return end(result.merged ? {stage: 'full-deferred'} : {error: err.message});
  }
}

// 0 landed, 1 a reported problem, 2 an error with nothing changed, 3 merged but tier 3 not run.
function exitCode(result) {
  if (result.error) return 2;
  if (result.stage === 'full-waiting' || result.stage === 'full-deferred') return 3;
  return result.ok ? 0 : 1;
}

module.exports = {land, exitCode, defaultDeps};
