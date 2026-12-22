'use strict';
// Tier script: runs tier 2 (component) or tier 3 (full), or lands a story, and prints ONE JSON line
// on stdout.
//   node tier.js component <story-id> --change <change> [--deadline-minutes <n>]
//   node tier.js full <change> [--deadline-minutes <n>] [--wait-minutes <n>]
//   node tier.js land <story-id> --change <change> --message <text> [--deadline-minutes <n>] [--wait-minutes <n>]
// Exit 0 passed, 1 a step failed or was cut off, 2 run error or bad arguments, 3 waiting: the
// full-run lock is held by another run (result has "waiting": true and the "holder"); start again.
// For `full` the deadline starts when the lock is taken; --wait-minutes (default 5) is the wait for it.
// `land` runs integrate, tier 2, merge and tier 3 and stops at the first problem; its deadline covers
// the whole call. Exit 0 merged and tier 3 passed, 1 a reported problem ("stage" names it), 2 error,
// nothing changed, 3 merged but tier 3 not run (stage "full-waiting" or "full-deferred"); run `full`.
// Internal helper for the conductor, not a user CLI. Behavior: openspec/specs/verification-tiers/spec.md.

const DEFAULT_DEADLINE_MINUTES = 110; // under the 120 minute limit of a background Bash task
const DEFAULT_WAIT_MINUTES = 5; // plus 110 stays under that limit

function parseArgs(argv) {
  const positional = [];
  let change = null;
  let message = null;
  let minutes = DEFAULT_DEADLINE_MINUTES;
  let waitMinutes = DEFAULT_WAIT_MINUTES;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--change' || a === '--message' || a === '--deadline-minutes' || a === '--wait-minutes') {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
      if (a === '--change') change = v;
      else if (a === '--message') message = v;
      else {
        const n = v.trim() === '' ? NaN : Number(v);
        if (!Number.isFinite(n) || n < 0) throw new Error(`${a} must be a number of minutes, 0 or more`);
        if (a === '--wait-minutes') waitMinutes = n;
        else minutes = n;
      }
    } else if (a.startsWith('--')) {
      throw new Error(`unknown option ${a}`);
    } else {
      positional.push(a);
    }
  }
  const [sub, ...rest] = positional;
  if (sub === 'land') {
    if (rest.length !== 1 || !change || message === null) {
      throw new Error('usage: tier.js land <story-id> --change <change> --message <text> [--deadline-minutes <n>] [--wait-minutes <n>]');
    }
    if (!message.trim()) throw new Error('--message must not be blank');
    return {sub, story: rest[0], change, message, minutes, waitMinutes};
  }
  if (message !== null) throw new Error('--message is only used by land');
  if (sub === 'component') {
    if (rest.length !== 1 || !change) throw new Error('usage: tier.js component <story-id> --change <change>');
    return {sub, story: rest[0], change, minutes};
  }
  if (sub === 'full') {
    if (rest.length !== 1 || change) throw new Error('usage: tier.js full <change> [--deadline-minutes <n>] [--wait-minutes <n>]; exit 3 means waiting for the full-run lock');
    return {sub, change: rest[0], minutes, waitMinutes};
  }
  throw new Error(`unknown subcommand ${sub === undefined ? '(none)' : sub}; use "component", "full" or "land"`);
}

async function main() {
  try {
    const args = parseArgs(process.argv.slice(2));
    const {runTier2, runTier3, exitCode} = require('../lib/tiers.js');
    const cwd = process.cwd();
    if (args.sub === 'land') {
      const epicLand = require('../lib/epic-land.js');
      const {story, change, message, minutes, waitMinutes} = args;
      const landed = await epicLand.land({cwd, story, change, message, minutes, waitMinutes});
      process.stdout.write(`${JSON.stringify(landed)}\n`);
      return epicLand.exitCode(landed);
    }
    const result = args.sub === 'component'
      ? await runTier2({cwd, story: args.story, change: args.change, deadline: Date.now() + args.minutes * 60000})
      : await runTier3({cwd, change: args.change, minutes: args.minutes, waitMinutes: args.waitMinutes});
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return exitCode(result);
  } catch (err) {
    process.stdout.write(`${JSON.stringify({ok: false, error: err && err.message ? err.message : String(err)})}\n`);
    return 2;
  }
}

main().then((code) => {
  process.exitCode = code;
});
