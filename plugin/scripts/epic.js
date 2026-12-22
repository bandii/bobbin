'use strict';
// Epic script: the git and tasks.md steps of a run. Prints ONE JSON line on stdout.
//   node epic.js start <change> [--hint sequential|<n>]
//   node epic.js ready <change> [--running a,b] [--held a,b] [--limit <n>]
//   node epic.js prepare|merge|discard <story-id> --change <change>
//   node epic.js integrate <story-id> --change <change> [--message <text>]
//   node epic.js commit-plan <change> [--message <text>]
//   node epic.js cleanup <change> [--dry-run] [--force]
//   node epic.js lessons <change> [--park <text> --topic <topic> | --clear]
// Exit 0 ok, 1 a reported problem (invalid stories, conflict, path violation, needs --force, ...), 2 an error
// or bad arguments. Takes change and story IDs, and a commit message. Internal helper for the conductor, not a user CLI.
// Behavior: openspec/specs/epic-execution/spec.md and openspec/specs/plugin-packaging/spec.md.

const VALUE_OPTIONS = new Set(['--change', '--hint', '--running', '--held', '--limit', '--message', '--park', '--topic']);
const FLAG_OPTIONS = new Set(['--dry-run', '--force', '--clear']);
const STORY_COMMANDS = new Set(['prepare', 'integrate', 'merge', 'discard']);
const ALLOWED = {
  start: ['--hint'],
  ready: ['--running', '--held', '--limit'],
  'commit-plan': ['--message'],
  cleanup: ['--dry-run', '--force'],
  lessons: ['--park', '--topic', '--clear'],
  prepare: ['--change'],
  integrate: ['--change', '--message'],
  merge: ['--change'],
  discard: ['--change'],
};
const USAGE = {
  start: 'start <change> [--hint sequential|<n>]',
  ready: 'ready <change> [--running a,b] [--held a,b] [--limit <n>]',
  'commit-plan': 'commit-plan <change> [--message <text>]',
  cleanup: 'cleanup <change> [--dry-run] [--force]',
  lessons: 'lessons <change> [--park <text> --topic <topic> | --clear]',
  prepare: 'prepare <story-id> --change <change>',
  integrate: 'integrate <story-id> --change <change> [--message <text>]',
  merge: 'merge <story-id> --change <change>',
  discard: 'discard <story-id> --change <change>',
};
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function parseArgs(argv) {
  const positional = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (FLAG_OPTIONS.has(a)) {
      opts[a] = true;
    } else if (a.startsWith('--')) {
      if (!VALUE_OPTIONS.has(a)) throw new Error(`unknown option ${a}`);
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
      opts[a] = v;
    } else {
      positional.push(a);
    }
  }
  const [sub, ...rest] = positional;
  if (!Object.prototype.hasOwnProperty.call(ALLOWED, sub)) {
    throw new Error(`unknown subcommand ${sub === undefined ? '(none)' : sub}; use ${Object.keys(ALLOWED).join(', ')}`);
  }
  for (const o of Object.keys(opts)) {
    if (!ALLOWED[sub].includes(o)) throw new Error(`${o} is not used by ${sub}; usage: epic.js ${USAGE[sub]}`);
  }
  if (rest.length !== 1) throw new Error(`usage: epic.js ${USAGE[sub]}`);
  const args = {sub};
  if (STORY_COMMANDS.has(sub)) {
    if (!opts['--change']) throw new Error(`usage: epic.js ${USAGE[sub]}`);
    args.id = rest[0];
    args.change = opts['--change'];
  } else {
    args.change = rest[0];
  }
  if (!NAME.test(args.change)) throw new Error(`"${args.change}" is not a change name`);
  if (args.id !== undefined && !NAME.test(args.id)) throw new Error(`"${args.id}" is not a story ID`);
  if (opts['--message'] !== undefined) {
    if (!opts['--message'].trim()) throw new Error('--message must not be blank');
    args.message = opts['--message'];
  }
  if (sub === 'lessons') {
    const park = opts['--park'];
    const topic = opts['--topic'];
    const clear = opts['--clear'] === true;
    if (park !== undefined && clear) throw new Error('--park and --clear cannot be used together');
    if (park !== undefined && (topic === undefined || !topic.trim())) throw new Error('--park needs --topic <topic>');
    if (park === undefined && topic !== undefined) throw new Error('--topic is only used with --park');
    if (park !== undefined && !park.trim()) throw new Error('--park text must not be blank');
    args.park = park;
    args.topic = topic;
    args.clear = clear;
  }
  const list = (v) => (v === undefined ? [] : v.split(',').map((s) => s.trim()).filter(Boolean));
  args.dryRun = opts['--dry-run'] === true;
  args.force = opts['--force'] === true;
  args.hint = opts['--hint'];
  args.running = list(opts['--running']);
  args.held = list(opts['--held']);
  if (opts['--limit'] !== undefined) {
    const n = Number(opts['--limit']);
    if (!Number.isInteger(n) || n < 1) throw new Error('--limit must be a whole number of at least 1');
    args.limit = n;
  }
  return args;
}

function exitCode(result, args) {
  if (args.sub === 'cleanup' && result.ok && !args.force && result.needsForce.length) return 1;
  if (result.ok) return 0;
  return result.error ? 2 : 1;
}

function main() {
  try {
    const args = parseArgs(process.argv.slice(2));
    const main_ = require('../lib/git.js').mainCheckout(process.cwd());
    const S = require('../lib/epic-start.js');
    const P = require('../lib/epic-prepare.js');
    const M = require('../lib/epic-merge.js');
    let result;
    switch (args.sub) {
      case 'start': {
        const h = S.effectiveLimit(args.hint, 1); // a bad hint is a bad argument
        if (h.error) throw new Error(h.error);
        result = S.start(main_, args.change, {hint: args.hint});
        break;
      }
      case 'ready': {
        let limit = args.limit;
        if (limit === undefined) {
          const {loadGateConfig} = require('../lib/gate.js');
          const cfg = loadGateConfig(main_);
          if (!cfg.ok) throw new Error(cfg.message);
          limit = S.effectiveLimit(undefined, cfg.config.parallel.max_workers).limit;
        }
        result = S.ready(main_, args.change, {running: args.running, held: args.held, limit});
        break;
      }
      case 'lessons': {
        const L = require('../lib/lessons.js');
        if (args.clear) L.clear(main_, args.change);
        else if (args.park !== undefined) L.park(main_, args.change, args.topic.trim(), args.park.trim());
        result = {ok: true, change: args.change, parked: L.readParked(main_, args.change), owned: L.owned(main_)};
        break;
      }
      case 'cleanup':
        result = require('../lib/epic-cleanup.js').cleanup(main_, args.change, {
          dryRun: args.dryRun,
          force: args.force
        });
        break;
      case 'prepare':
        result = P.prepare(main_, args.change, args.id);
        break;
      case 'discard':
        result = P.discard(main_, args.change, args.id);
        break;
      case 'integrate':
        result = M.integrate(main_, args.change, args.id, {message: args.message});
        break;
      case 'merge':
        result = M.merge(main_, args.change, args.id);
        break;
      default:
        result = M.commitPlan(main_, args.change, {message: args.message});
    }
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return exitCode(result, args);
  } catch (err) {
    process.stdout.write(`${JSON.stringify({ok: false, error: err && err.message ? err.message : String(err)})}\n`);
    return 2;
  }
}

process.exitCode = main();
