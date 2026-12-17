# worker-guard Specification

## Purpose

Keeps worker subagents from changing git history, which only the conductor may do, without restricting the conductor or the human's own sessions (`PreToolUse` hook on `Bash`).

## Requirements

### Requirement: Applies to workers only
The guard SHALL act on `Bash` tool calls only when the hook input identifies the Bobbin worker through `agent_type`. Calls from the main session SHALL always be allowed.

#### Scenario: Conductor commits
- **WHEN** the main session runs `git commit`
- **THEN** the guard allows it

### Requirement: Block git writes
The guard SHALL block the git subcommands listed under "Blocked git subcommands" when issued by a worker, including with `-C <dir>` or other global options and inside `cd <dir> && ...` compound commands. The block reason SHALL tell the worker that the conductor commits.

#### Scenario: Worker commits
- **WHEN** a worker runs `cd <worktree> && git add -A && git commit -m x`
- **THEN** the call is blocked and the worker sees the reason

#### Scenario: Read-only git
- **WHEN** a worker runs `git status`, `git diff` or `git log`
- **THEN** the call is allowed

#### Scenario: Git with global options
- **WHEN** a worker runs `git -C /repo/.bobbin/worktrees/a.b -c user.name=x rebase main`
- **THEN** the call is blocked

#### Scenario: Restore files
- **WHEN** a worker runs `git checkout -- src/a.js` or `git restore src/a.js`
- **THEN** the call is allowed

#### Scenario: Switch branch
- **WHEN** a worker runs `git checkout main` or `git checkout -b other`
- **THEN** the call is blocked and the reason suggests `git restore` for files

### Requirement: Declared limits
The guard SHALL be documented as a guard and not a security boundary: it matches command text and cannot stop a worker that runs git through another program.

#### Scenario: Documentation
- **WHEN** a user reads the plugin README
- **THEN** it states this limit and that the boundary is the user's own account and the conductor's diff check

### Requirement: Blocked git subcommands
The blocked subcommands SHALL be `commit`, `push`, `pull`, `merge`, `rebase`, `reset`, `cherry-pick`, `revert`, `am`, `stash`, `update-ref`, `tag`, `switch` and `worktree`, plus `checkout` in any form other than restoring paths after `--`, and `branch` with a delete, move, copy or force flag. Every other git subcommand SHALL be allowed.

#### Scenario: Stash hides work
- **WHEN** a worker runs `git stash`
- **THEN** the call is blocked, because the conductor commits what is in the worktree

#### Scenario: Branch listing
- **WHEN** a worker runs `git branch --show-current`
- **THEN** the call is allowed

#### Scenario: Branch delete
- **WHEN** a worker runs `git branch -D bobbin-story/x`
- **THEN** the call is blocked

### Requirement: Nested and wrapped commands
The guard SHALL find blocked git commands in every part of a compound command (`&&`, `||`, `;`, `|`, newlines), inside `bash -c`, `sh -c` and `cmd /c` strings, inside `$(...)` and backticks, and after the wrappers `env`, `command`, `exec`, `time`, `nohup` and `xargs`. Git named in an argument of another program, such as `echo "git commit"`, SHALL NOT be blocked.

#### Scenario: Nested shell
- **WHEN** a worker runs `bash -c "git push origin HEAD"`
- **THEN** the call is blocked

#### Scenario: Text mentioning git
- **WHEN** a worker runs `grep -n "git commit" docs/design.md`
- **THEN** the call is allowed
