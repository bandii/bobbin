'use strict';
// Go script: prints the next step of a change (or of every active change) as ONE JSON line.
//   node go.js [<change>]
// Read-only. Exit 0 for a result (also `unknown` and `archived`), 2 for bad arguments or no
// git repository. Behavior: openspec/changes/guided-flow/design.md (decisions 2-3).

const CHANGE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function print(result) {
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

function parseArgs(argv) {
  const positional = [];
  for (const a of argv) {
    if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    positional.push(a);
  }
  if (positional.length > 1) throw new Error('usage: go.js [<change>]');
  const change = positional[0];
  if (change !== undefined && !CHANGE_NAME.test(change)) throw new Error(`"${change}" is not a change name`);
  return { change };
}

function main() {
  try {
    const { change } = parseArgs(process.argv.slice(2));
    const { nextStep, listChanges } = require('../lib/go.js');
    const cwd = process.cwd();
    require('../lib/git.js').topLevel(cwd); // fails outside a repository
    if (change === undefined) print({ ok: true, changes: listChanges(cwd) });
    else print({ ok: true, ...nextStep(cwd, change) });
    return 0;
  } catch (err) {
    print({ ok: false, error: err && err.message ? err.message : String(err) });
    return 2;
  }
}

process.exitCode = main();
