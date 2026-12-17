'use strict';
// worker-guard (PreToolUse on Bash). Blocks a Bobbin worker's git commands that write history or
// move branches; the conductor does those. Main-session calls are never touched. Any error in
// the guard allows the call: it is a guard, not a security boundary.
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
    let reason = `Workers do not run \`git ${found.subcommand}\` (in: ${found.segment}); the conductor commits, merges and switches branches. Edit files only, and leave your changes uncommitted in the worktree.`;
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
