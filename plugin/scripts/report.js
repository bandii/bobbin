'use strict';
// Report script: prints the run report of a change as Markdown on stdout.
//   node report.js <change> [--save]
// Exit 0 report printed (and saved with --save), 1 unknown change (the known ones are listed),
// 2 an error or bad arguments. Reads only; --save writes openspec/changes/<change>/bobbin-report.md.
// Behavior: openspec/changes/report (design.md decisions 1 and 9).

const fs = require('fs');
const path = require('path');

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const USAGE = 'usage: report.js <change> [--save]';

function parseArgs(argv) {
  let save = false;
  const positional = [];
  for (const a of argv) {
    if (a === '--save') save = true;
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}; ${USAGE}`);
    else positional.push(a);
  }
  if (positional.length !== 1) throw new Error(USAGE);
  if (!NAME.test(positional[0])) throw new Error(`"${positional[0]}" is not a change name`);
  return { change: positional[0], save };
}

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function main() {
  try {
    const { change, save } = parseArgs(process.argv.slice(2));
    const root = require('../lib/git.js').mainCheckout(process.cwd());
    const R = require('../lib/report.js');
    const data = R.collect(root, change);
    if (!data.known) {
      const list = data.changes.length ? data.changes.map((c) => `- ${c}`).join('\n') : '(none)';
      process.stdout.write(`Unknown change "${change}". Known changes in openspec/changes/:\n${list}\n`);
      return 1;
    }
    const text = require('../lib/report-markdown.js').render(R.compute(data));
    if (save) {
      const dir = path.join(root, 'openspec', 'changes', change);
      if (!fs.existsSync(dir)) throw new Error(`cannot save: ${path.join('openspec', 'changes', change)} does not exist in the main checkout`);
      fs.writeFileSync(path.join(dir, 'bobbin-report.md'), `Saved on ${today()}\n\n${text}`);
    }
    process.stdout.write(text);
    return 0;
  } catch (err) {
    process.stderr.write(`${err && err.message ? err.message : String(err)}\n`);
    return 2;
  }
}

process.exitCode = main();
