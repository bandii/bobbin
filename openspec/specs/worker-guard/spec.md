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
The guard SHALL block `git commit`, `git push`, `git merge`, `git rebase`, `git reset`, `git checkout` or `git switch` of another branch, `git tag`, `git branch -D` and `git worktree` subcommands when issued by a worker, including with `-C <dir>` and inside `cd <dir> && ...` compound commands. The block reason SHALL tell the worker that the conductor commits.

#### Scenario: Worker commits
- **WHEN** a worker runs `cd <worktree> && git add -A && git commit -m x`
- **THEN** the call is blocked and the worker sees the reason

#### Scenario: Read-only git
- **WHEN** a worker runs `git status`, `git diff` or `git log`
- **THEN** the call is allowed

### Requirement: Declared limits
The guard SHALL be documented as a guard and not a security boundary: it matches command text and cannot stop a worker that runs git through another program.

#### Scenario: Documentation
- **WHEN** a user reads the plugin README
- **THEN** it states this limit and that the boundary is the user's own account and the conductor's diff check
