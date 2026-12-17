'use strict';
// archive-gate (UserPromptSubmit). Blocks a typed OpenSpec archive prompt while the change's
// Bobbin run is unfinished or unmerged. Ordinary prompts pass without running git. Errors block,
// so an archive is never allowed by accident. Behavior: openspec/specs/archive-gate/spec.md.

const { readHookInput } = require('../lib/input.js');

function main() {
  let input;
  try {
    input = readHookInput();
  } catch {
    return 0;
  }
  try {
    const { parseArchivePrompt, decideArchive } = require('../lib/archive.js');
    if (!parseArchivePrompt(input.prompt)) return 0;
    const r = decideArchive(input.prompt, input.cwd || process.cwd());
    if (r.allow) return 0;
    process.stderr.write(`${r.reason}\n`);
    return 2;
  } catch (err) {
    process.stderr.write(`archive-gate could not check the change and blocks the archive: ${err && err.message ? err.message : err}\n`);
    return 2;
  }
}

process.exit(main());
