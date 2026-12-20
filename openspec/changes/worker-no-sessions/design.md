# Design

## Context

`plugin/lib/git-command.js` already reads shell text: it splits compound commands, follows `bash -c`, `cmd /c`, `$(...)`, backticks, and skips `VAR=value` and wrappers such as `env` and `sudo`. `findBlockedGit` walks the commands and checks git ones. `worker-guard.js` calls it for worker `Bash` calls.

## Decisions

1. **Reuse the reader.** Move the walk (shells, `cmd /c`, wrappers) into one helper, `findInCommands(command, check)`. `findBlockedGit` and the new `findClaudeSession` both call it with their own `check`. One reader means one set of nesting rules. Existing git tests must still pass unchanged.
2. **What counts as a session start.** `basename(word)` without `.exe` or `.cmd` equals `claude`, or the command is `npx`, `bunx`, `pnpx`, `npm`, `pnpm` or `yarn` and one of its words starts with `@anthropic-ai/claude-code`. All arguments are blocked, including `--version`: a worker has no use for the CLI. Simple beats clever.
3. **Order in the hook.** Check `claude` first, then git, in the same `try` block. A throw allows the call (fail open), as today.
4. **Message.** `A story is one Claude session. Do not start another (in: <segment>). If the story is too big, finish with RESULT: blocked and say how to split it.`
5. **Docs.** One bullet in the README gap list and in the §7 `worker-guard` row; a line in `docs/design.md` §18 next to the PowerShell gap.

## Risks

- A script or alias still gets through, and so does the `PowerShell` tool. This is accepted, as for git.
- A refactor of `findBlockedGit` could change its behavior. The existing `@hooks.worker-guard` tests guard against that.
