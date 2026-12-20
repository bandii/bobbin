## ADDED Requirements

### Requirement: No second Claude session
The guard SHALL block a worker's `Bash` call that starts the Claude Code CLI: the command `claude` (also `claude.exe` and `claude.cmd`) with any arguments, or a package runner (`npx`, `bunx`, `pnpx`, `npm exec`, `pnpm dlx`, `yarn dlx`) given a package that starts with `@anthropic-ai/claude-code`. The block reason SHALL say that a story is one session, and that the worker finishes with `RESULT: blocked` when the story is too big.

#### Scenario: Headless session
- **WHEN** a worker runs `claude -p "write the tests"`
- **THEN** the call is blocked and the reason says a story is one session

#### Scenario: Package runner
- **WHEN** a worker runs `npx @anthropic-ai/claude-code -p x` or `pnpm dlx @anthropic-ai/claude-code`
- **THEN** the call is blocked

#### Scenario: Conductor starts a session
- **WHEN** the main session runs `claude -p x`
- **THEN** the guard allows it

### Requirement: Session check scope
The guard SHALL find a Claude session start in the same places as a git command (see "Nested and wrapped commands"). Text that only mentions `claude`, such as `grep claude README.md` or `echo claude`, SHALL NOT count as a command. When the session check throws, the call SHALL be allowed, as for the git check.

#### Scenario: Compound command
- **WHEN** a worker runs `cd <worktree> && claude -p x`
- **THEN** the call is blocked

#### Scenario: Nested shell
- **WHEN** a worker runs `bash -c "claude -p x"`
- **THEN** the call is blocked

#### Scenario: Text mentioning claude
- **WHEN** a worker runs `grep -n claude docs/design.md`
- **THEN** the call is allowed

### Requirement: Session gaps documented
The documentation SHALL state that the second-session block is a guard and not a boundary: the `PowerShell` tool is not checked, and a script, an alias or a disguised command can still start `claude`.

#### Scenario: Documentation
- **WHEN** a user reads the plugin README
- **THEN** its list of known gaps names the second Claude session
