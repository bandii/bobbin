'use strict';
// Stories script: checks a change's stories and keeps the planning copy of tasks.md.
// Prints ONE JSON line on stdout.
//   node stories.js check <change>
//   node stories.js snapshot <change> [--remove]
// Exit 0 everything passes, 1 problems found, 2 the check cannot run or bad arguments.
// Internal helper for the planning step and the conductor, not a user CLI.
// Behavior: openspec/changes/change-planning (Decisions 1-4).

const fs = require('fs');
const path = require('path');

const CHANGE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
// checkChange answers these three with a single error and no stories; they mean "cannot run".
const CANNOT_RUN = new Set(['bad-change-name', 'change-missing', 'tasks-missing']);

function parseArgs(argv) {
  const positional = [];
  let remove = false;
  for (const a of argv) {
    if (a === '--remove') remove = true;
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else positional.push(a);
  }
  const [sub, ...rest] = positional;
  if (sub === 'check') {
    if (rest.length !== 1 || remove) throw new Error('usage: stories.js check <change>');
    return { sub, change: rest[0] };
  }
  if (sub === 'snapshot') {
    if (rest.length !== 1) throw new Error('usage: stories.js snapshot <change> [--remove]');
    return { sub, change: rest[0], remove };
  }
  throw new Error(`unknown subcommand ${sub === undefined ? '(none)' : sub}; use "check" or "snapshot"`);
}

function print(result) {
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

function copyPath(root, change) {
  return path.join(root, '.bobbin', 'planning', change, 'tasks.md');
}

function check(root, change) {
  const { checkChange, compareTaskLines } = require('../lib/validate-stories.js');
  const { changedFiles } = require('../lib/git.js');
  const r = checkChange(root, change);
  if (r.stories === null && r.errors.some((e) => CANNOT_RUN.has(e.code))) {
    print({ ok: false, error: r.errors[0].message });
    return 2;
  }
  const configInvalid = r.stories === null;
  const prefix = `openspec/changes/${change}/`;
  const uncommitted = changedFiles(root).filter((f) => f.startsWith(prefix));

  let kept = null;
  const copy = copyPath(root, change);
  if (!configInvalid && fs.existsSync(copy)) {
    kept = compareTaskLines(
      fs.readFileSync(copy, 'utf8'),
      fs.readFileSync(path.join(root, 'openspec', 'changes', change, 'tasks.md'), 'utf8'),
    );
  }
  const ok = r.ok && (kept === null || kept.ok);
  print({
    ok,
    change,
    config: configInvalid ? 'invalid' : 'ok',
    errors: r.errors,
    warnings: r.warnings,
    stories: (r.stories || []).map((g) => ({
      id: g.id,
      key: g.key,
      heading: g.heading,
      paths: g.paths || [],
      depends: g.depends,
      tasks: g.tasks.length,
      done: g.tasks.filter((t) => t.done).length,
    })),
    uncommitted,
    kept,
  });
  return ok ? 0 : 1;
}

function snapshot(root, change, remove) {
  const copy = copyPath(root, change);
  if (remove) {
    const existed = fs.existsSync(copy);
    fs.rmSync(copy, { force: true });
    try {
      fs.rmdirSync(path.dirname(copy)); // only when empty
    } catch (err) {
      // missing or not empty: leave it
    }
    print({ ok: true, change, removed: existed });
    return 0;
  }
  const source = path.join(root, 'openspec', 'changes', change, 'tasks.md');
  if (!fs.existsSync(source)) {
    print({ ok: false, error: `Change "${change}" has no tasks.md to copy` });
    return 2;
  }
  if (fs.existsSync(copy)) {
    print({ ok: true, change, existing: true, path: path.relative(root, copy).replace(/\\/g, '/') });
    return 0;
  }
  const { ensureBobbinDir } = require('../lib/bobbin-dir.js');
  const dir = ensureBobbinDir(root, 'planning', change);
  fs.copyFileSync(source, path.join(dir, 'tasks.md'));
  print({ ok: true, change, existing: false, path: path.relative(root, copy).replace(/\\/g, '/') });
  return 0;
}

function main() {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (!CHANGE_NAME.test(args.change)) throw new Error(`"${args.change}" is not a change name`);
    const root = require('../lib/git.js').mainCheckout(process.cwd());
    return args.sub === 'check' ? check(root, args.change) : snapshot(root, args.change, args.remove);
  } catch (err) {
    print({ ok: false, error: err && err.message ? err.message : String(err) });
    return 2;
  }
}

process.exitCode = main();
