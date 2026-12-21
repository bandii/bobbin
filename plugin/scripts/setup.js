'use strict';
// Setup script: prints the state of a project for /bobbin:setup as ONE JSON line.
//   node setup.js check [--servers <a,b>]   read-only
//   node setup.js prepare                   writes .bobbin/.gitignore only
// Exit 0 for a result, 2 for bad arguments or no git repository.
// Behavior: openspec/changes/setup-command/design.md (decision 2).

const SERVER_NAME = /^[A-Za-z0-9_-]+$/;

function print(result) {
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

function parseServers(value) {
  if (value === '') return [];
  const names = value.split(',');
  for (const n of names) if (!SERVER_NAME.test(n)) throw new Error(`"${n}" is not a server name`);
  return [...new Set(names)];
}

function parseArgs(argv) {
  const [call, ...rest] = argv;
  if (call !== 'check' && call !== 'prepare') throw new Error('usage: setup.js check [--servers <a,b>] | prepare');
  let servers;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (call === 'check' && a === '--servers') {
      if (i + 1 >= rest.length) throw new Error('--servers needs a value');
      servers = parseServers(rest[++i]);
    } else if (call === 'check' && a.startsWith('--servers=')) {
      servers = parseServers(a.slice('--servers='.length));
    } else if (a.startsWith('--')) {
      throw new Error(`unknown option ${a}`);
    } else {
      throw new Error(`unexpected argument ${a}`);
    }
  }
  return { call, servers };
}

function main() {
  try {
    const { call, servers } = parseArgs(process.argv.slice(2));
    const repo = require('../lib/git.js').topLevel(process.cwd()); // fails outside a repository
    const lib = require('../lib/setup.js');
    print(call === 'check' ? lib.checkSetup(repo, { servers }) : lib.prepare(repo));
    return 0;
  } catch (err) {
    print({ ok: false, error: err && err.message ? err.message : String(err) });
    return 2;
  }
}

process.exitCode = main();
