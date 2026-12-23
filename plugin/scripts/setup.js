'use strict';
// Setup script: prints the state of a project for /bobbin:setup as ONE JSON line.
//   node setup.js check [--servers <a,b>]   read-only
//   node setup.js prepare                   writes .bobbin/.gitignore only
//   node setup.js telemetry --target <id>   writes the telemetry opt-out, after the human agreed
// Exit 0 for a result, 2 for bad arguments or no git repository.
// Behavior: openspec/specs/project-setup/spec.md.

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
  if (!['check', 'prepare', 'telemetry'].includes(call)) {
    throw new Error('usage: setup.js check [--servers <a,b>] | prepare | telemetry --target <id>');
  }
  let servers;
  let target;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (call === 'check' && a === '--servers') {
      if (i + 1 >= rest.length) throw new Error('--servers needs a value');
      servers = parseServers(rest[++i]);
    } else if (call === 'check' && a.startsWith('--servers=')) {
      servers = parseServers(a.slice('--servers='.length));
    } else if (call === 'telemetry' && a === '--target') {
      if (i + 1 >= rest.length) throw new Error('--target needs a value');
      target = rest[++i];
    } else if (call === 'telemetry' && a.startsWith('--target=')) {
      target = a.slice('--target='.length);
    } else if (a.startsWith('--')) {
      throw new Error(`unknown option ${a}`);
    } else {
      throw new Error(`unexpected argument ${a}`);
    }
  }
  if (call === 'telemetry' && !target) throw new Error('telemetry needs --target <id>');
  return { call, servers, target };
}

function main() {
  try {
    const { call, servers, target } = parseArgs(process.argv.slice(2));
    const repo = require('../lib/git.js').topLevel(process.cwd()); // fails outside a repository
    const lib = require('../lib/setup.js');
    if (call === 'telemetry') {
      const fs2 = require('fs');
      const os2 = require('os');
      const {applyTelemetry} = require('../lib/telemetry.js');
      const r = applyTelemetry(target, {
        home: os2.homedir(),
        exists: (f2) => fs2.existsSync(f2),
        read: (f2) => (fs2.existsSync(f2) ? fs2.readFileSync(f2, 'utf8') : null),
        write: (f2, text) => { fs2.mkdirSync(require('path').dirname(f2), {recursive: true}); fs2.appendFileSync(f2, text); },
        run: (argv) => {
          const p = require('child_process').spawnSync(argv[0], argv.slice(1), {encoding: 'utf8', windowsHide: true, timeout: 30 * 1000});
          return {ok: !p.error && p.status === 0, stdout: p.stdout || '', stderr: p.stderr || ''};
        },
      });
      print(r);
      return r.ok ? 0 : 2;
    }
    print(call === 'check' ? lib.checkSetup(repo, { servers }) : lib.prepare(repo));
    return 0;
  } catch (err) {
    print({ ok: false, error: err && err.message ? err.message : String(err) });
    return 2;
  }
}

process.exitCode = main();
