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
The guard SHALL block every git command issued by a worker that is not on the list under "Allowed git commands", including with `-C <dir>` or other global options and inside `cd <dir> && ...` compound commands. A git command whose subcommand cannot be read from the command text, for example because it comes from a variable or a substitution, SHALL be blocked. The block reason SHALL tell the worker that the conductor commits.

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

#### Scenario: Unlisted command
- **WHEN** a worker runs `git symbolic-ref HEAD refs/heads/main`, `git clean -fd` or `git fetch`
- **THEN** the call is blocked

#### Scenario: Subcommand from a variable
- **WHEN** a worker runs `git $CMD` or `git $(echo commit)`
- **THEN** the call is blocked

### Requirement: Declared limits
The guard SHALL be documented as a guard and not a security boundary: it matches command text and cannot stop a worker that runs git through another program.

#### Scenario: Documentation
- **WHEN** a user reads the plugin README
- **THEN** it states this limit and that the boundary is the user's own account and the conductor's diff check

### Requirement: Nested and wrapped commands
The guard SHALL find git commands in every part of a compound command (`&&`, `||`, `;`, `|`, `&`, newlines), in `-c` strings of `bash`, `sh`, `zsh`, `dash` and `ksh`, in `cmd /c` and `/k` strings, in `$(...)` and backticks, and after `VAR=value` and the wrappers `env`, `command`, `builtin`, `exec`, `time`, `nohup`, `sudo` and `xargs`. Git in another program's argument, such as `echo "git commit"`, or in a heredoc body SHALL NOT count as a command.

#### Scenario: Nested shell
- **WHEN** a worker runs `bash -c "git push origin HEAD"`
- **THEN** the call is blocked

#### Scenario: Text mentioning git
- **WHEN** a worker runs `grep -n "git commit" docs/design.md`
- **THEN** the call is allowed

#### Scenario: Wrapper
- **WHEN** a worker runs `env GIT_X=1 git commit -m x` or `sudo git push`
- **THEN** the call is blocked

### Requirement: Allowed git commands
A worker SHALL be allowed only these git commands: `status`, `diff`, `log`, `show`, `blame`, `grep`, `ls-files`, `ls-tree`, `cat-file`, `rev-parse`, `rev-list`, `describe`, `shortlog`, `merge-base`, `name-rev`, `for-each-ref`, `show-ref`, `check-ignore`, `check-attr`, `version`, `help`, `restore`, `checkout` only with `--` before paths and without a branch option, `branch` only to list or show branches, and `git` with no subcommand.

#### Scenario: Branch listing
- **WHEN** a worker runs `git branch --show-current` or `git branch -a`
- **THEN** the call is allowed

#### Scenario: Branch created
- **WHEN** a worker runs `git branch new-name` or `git branch -D bobbin-story/x`
- **THEN** the call is blocked

#### Scenario: Stash hides work
- **WHEN** a worker runs `git stash`
- **THEN** the call is blocked, because the conductor commits what is in the worktree

#### Scenario: Version check
- **WHEN** a worker runs `git --version`
- **THEN** the call is allowed

### Requirement: Global options that start programs
The guard SHALL block a worker's git command that uses the global options `-c`, `--config-env` or `--exec-path=<dir>`, even with an allowed subcommand, because these options can make git run other programs.

#### Scenario: Config option with a read command
- **WHEN** a worker runs `git -c core.pager=less log`
- **THEN** the call is blocked

#### Scenario: Directory option
- **WHEN** a worker runs `git -C /repo/.bobbin/worktrees/a.b status`
- **THEN** the call is allowed
