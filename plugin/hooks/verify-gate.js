'use strict';
// verify-gate (SubagentStop). Blocks a Bobbin worker that reports RESULT: done until its story
// steps pass. Exit 2 with the reason on stderr blocks; exit 0 allows. Any unexpected error blocks,
// so an unverified done never slips through. Behavior: openspec/specs/verify-gate/spec.md.

const { readHookInput, isWorker } = require('../lib/input.js');

async function main() {
  let input;
  try {
    input = readHookInput();
  } catch (err) {
    return 0; // unreadable input: nothing to identify, so not a worker we can check
  }
  if (!isWorker(input)) return 0;
  try {
    const { decide } = require('../lib/gate.js');
    const r = await decide(input);
    if (r.allow) return 0;
    process.stderr.write(`${r.reason}\n`);
    return 2;
  } catch (err) {
    process.stderr.write(`verify-gate failed and blocks to be safe: ${err && err.stack ? err.stack : err}\n`);
    return 2;
  }
}

main().then((code) => process.exit(code));
