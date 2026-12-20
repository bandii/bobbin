# Tasks

## 1. Find a Claude session in command text
Story: detect
Paths: plugin/lib/git-command.js, test/lib/git-command.test.js
Acceptance: `findClaudeSession("cd x && claude -p y")` returns a hit; `findClaudeSession("grep claude README.md")` returns null; all existing git tests still pass

- [ ] 1.1 In `plugin/lib/git-command.js`, move the walk over commands (shell `-c` strings, `cmd /c`, wrappers) into `findInCommands(command, check, depth)`. Make `findBlockedGit` use it.

  Verify: `node --test test/lib/git-command.test.js` passes with no existing test changed.
- [ ] 1.2 Add `findClaudeSession(command)` and export it. It returns `{ segment }` for a command named `claude`, `claude.exe` or `claude.cmd`, or for `npx`, `bunx`, `pnpx`, `npm`, `pnpm` or `yarn` with a word that starts with `@anthropic-ai/claude-code`. Otherwise it returns `null`.

  Verify with new tests in `test/lib/git-command.test.js`, named `@worker-no-sessions.detect ...`, covering the spec scenarios "Headless session", "Package runner", "Compound command", "Nested shell" and "Text mentioning claude", plus `env X=1 claude`, `sudo claude` and `$(claude -p x)`.

## 2. Block it in the hook and document the gaps
Story: guard
Depends: detect
Paths: plugin/hooks/worker-guard.js, test/packaging/worker-guard.test.js, README.md, docs/design.md

- [ ] 2.1 In `plugin/hooks/worker-guard.js`, call `findClaudeSession` for worker `Bash` calls before the git check, in the same fail-open `try`. Block with the message from design decision 4.

  Verify with `test/packaging/worker-guard.test.js`, tests named `@worker-no-sessions.guard ...`, run as a real hook process: a worker `claude -p x` exits 2 and the reason says "one Claude session"; a worker `git status` and `grep claude x` exit 0; the main session `claude -p x` exits 0.
- [ ] 2.2 Update the docs:
  - in `README.md`, add a bullet to "Known gaps, on purpose" that a second Claude session can still start through `PowerShell`, a script or an alias, and add one line to the guards list;
  - in `docs/design.md`, add the block to the §7 `worker-guard` row and a line in §18 next to the PowerShell gap.

  Verify: `grep -n "second Claude session" README.md docs/design.md` finds both files.
