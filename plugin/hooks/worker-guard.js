'use strict';
// worker-guard (PreToolUse on Bash and MCP tools). Allows a Bobbin worker only read-only git
// commands and `git restore`; the conductor commits, merges and switches branches. A worker may
// call only the MCP entries listed in bobbin.yaml. Main-session calls are never touched.
// The git check fails open on any error (a guard, not a security boundary); the MCP check fails closed.
// Behavior: openspec/specs/worker-guard/spec.md.

const { readHookInput, isWorker } = require('../lib/input.js');

function checkMcp(input) {
  try {
    const gitLib = require('../lib/git.js');
    const { loadGateConfig } = require('../lib/gate.js');
    const { isAllowed, formatEntries } = require('../lib/mcp.js');
    const main = gitLib.mainCheckout(input.cwd || process.cwd());
    const loaded = loadGateConfig(main);
    if (!loaded.ok) {
      process.stderr.write(`${loaded.message}\n`);
      return 2;
    }
    const entries = loaded.config.mcp || [];
    if (isAllowed(entries, input.tool_name)) return 0;
    const allowed = entries.length
      ? `The MCP entries allowed in bobbin.yaml are: ${formatEntries(entries).join(', ')}.`
      : 'bobbin.yaml allows no MCP tools for workers.';
    process.stderr.write(`Workers may not call \`${input.tool_name}\`. ${allowed} If you need this tool, finish with RESULT: blocked and name \`${input.tool_name}\`.\n`);
    return 2;
  } catch (err) {
    process.stderr.write(`worker-guard could not check the MCP call: ${err && err.message ? err.message : err}\n`);
    return 2;
  }
}

function main() {
  let input;
  try {
    input = readHookInput();
  } catch {
    return 0;
  }
  if (!isWorker(input)) return 0;
  if (typeof input.tool_name === 'string' && input.tool_name.startsWith('mcp__')) return checkMcp(input);
  if (input.tool_name !== 'Bash') return 0;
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
