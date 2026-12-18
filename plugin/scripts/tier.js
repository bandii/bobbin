'use strict';
// Tier script: runs tier 2 (component) or tier 3 (full) and prints ONE JSON line on stdout.
//   node tier.js component <story-id> --change <change> [--deadline-minutes <n>]
//   node tier.js full <change> [--deadline-minutes <n>]
// Exit 0 passed, 1 a step failed or was cut off, 2 run error or bad arguments.
// Internal helper for the conductor, not a user CLI. Behavior: openspec/specs/verification-tiers/spec.md.

const DEFAULT_DEADLINE_MINUTES = 110; // under the 120 minute limit of a background Bash task

function parseArgs(argv) {
  const positional = [];
  let change = null;
  let minutes = DEFAULT_DEADLINE_MINUTES;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--change' || a === '--deadline-minutes') {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
      if (a === '--change') change = v;
      else {
        minutes = Number(v);
        if (!Number.isFinite(minutes) || minutes < 0) throw new Error('--deadline-minutes must be a number of minutes, 0 or more');
      }
    } else if (a.startsWith('--')) {
      throw new Error(`unknown option ${a}`);
    } else {
      positional.push(a);
    }
  }
  const [sub, ...rest] = positional;
  if (sub === 'component') {
    if (rest.length !== 1 || !change) throw new Error('usage: tier.js component <story-id> --change <change>');
    return { sub, story: rest[0], change, minutes };
  }
  if (sub === 'full') {
    if (rest.length !== 1 || change) throw new Error('usage: tier.js full <change>');
    return { sub, change: rest[0], minutes };
  }
  throw new Error(`unknown subcommand ${sub === undefined ? '(none)' : sub}; use "component" or "full"`);
}

async function main() {
  try {
    const args = parseArgs(process.argv.slice(2));
    const { runTier2, runTier3, exitCode } = require('../lib/tiers.js');
    const deadline = Date.now() + args.minutes * 60000;
    const cwd = process.cwd();
    const result = args.sub === 'component'
      ? await runTier2({ cwd, story: args.story, change: args.change, deadline })
      : await runTier3({ cwd, change: args.change, deadline });
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return exitCode(result);
  } catch (err) {
    process.stdout.write(`${JSON.stringify({ ok: false, error: err && err.message ? err.message : String(err) })}\n`);
    return 2;
  }
}

main().then((code) => {
  process.exitCode = code;
});
