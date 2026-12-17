'use strict';
// worker-guard (PreToolUse on Bash). Allows a Bobbin worker only read-only git commands and
// `git restore`; the conductor commits, merges and switches branches. Main-session calls are
// never touched. Any error in the guard allows the call: it is a guard, not a security boundary.
// Behavior: openspec/specs/worker-guard/spec.md.

const { readHookInput, isWorker } = require('../lib/input.js');

function main() {
  let input;
  try {
    input = readHookInput();
  } catch {
    return 0;
  }
  if (!isWorker(input) || input.tool_name !== 'Bash') return 0;
  try {
    const { findBlockedGit } = require('../lib/git-command.js');
    const command = input.tool_input && input.tool_input.command;
    const found = findBlockedGit(typeof command === 'string' ? command : '');
    if (!found) return 0;
    const what = found.subcommand.startsWith('-') ? `git ${found.subcommand} <...>` : `git ${found.subcommand}`;
    let reason = `Workers do not run \`${what}\` (in: ${found.segment}); the conductor commits, merges and switches branches. Workers may only run read-only git (status, diff, log, show, blame, grep, ls-files, rev-parse, ...) and \`git restore\`. Edit files only, and leave your changes uncommitted in the worktree. If you need another git command, finish with RESULT: blocked and say why.`;
    if (found.subcommand === 'checkout' || found.subcommand === 'switch') {
      reason += ' To restore a file, use `git restore <file>` or `git checkout -- <file>`.';
    }
    process.stderr.write(`${reason}\n`);
    return 2;
  } catch {
    return 0;
  }
}

process.exit(main());
