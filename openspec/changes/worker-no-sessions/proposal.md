# Proposal

## Why

A story is one unit of work in one Claude session. Today a worker can run `claude -p "..."` from `Bash` and start a second, headless session. That session is outside the conductor's view: it has its own model, its own tools and its own cost, and the conductor's transcript report does not count it. Splitting a story this way also hides that the story is too big. The worker should finish with `RESULT: blocked` and let the human or the planner split the story.

## What Changes

- **worker-guard blocks a second Claude session.** A worker's `Bash` call is blocked when it starts the Claude Code CLI: `claude` (also `claude.exe`, `claude.cmd`), or a package runner such as `npx @anthropic-ai/claude-code`. The guard looks in the same places as for git: compound commands, `bash -c` strings, `$(...)`, backticks and wrappers.
- **The reason tells the worker what to do:** a story is one session; if the story is too big, finish with `RESULT: blocked`.
- **The check fails open**, like the git check. Text that only mentions `claude`, such as `grep claude README.md`, is not a command and stays allowed.
- **Accepted gaps, documented:** the `PowerShell` tool is not checked, and a script, an alias or a disguised command can still start `claude`. This follows the earlier decision that Bobbin has guards and not strict limits. The README and `docs/design.md` say so.

**Out of scope.** Checking the `PowerShell` tool. Blocking other programs that call a model API.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `worker-guard`: new requirements for the second-session block and its documented gaps.

## Impact

- Code: `plugin/lib/git-command.js` (a shared walk over commands and a new `findClaudeSession`), `plugin/hooks/worker-guard.js`.
- Tests: `test/lib/git-command.test.js`, `test/packaging/worker-guard.test.js`.
- Docs: `README.md` ("Known gaps, on purpose" and the guards list), `docs/design.md` §7 and §18.
- No new dependencies. No change to `hooks.json`: the matcher already covers `Bash`.
