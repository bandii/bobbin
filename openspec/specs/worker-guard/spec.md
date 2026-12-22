# worker-guard Specification

## Purpose

Keeps worker subagents from changing git history, which only the conductor may do, and limits their MCP and skill calls to what `bobbin.yaml` allows, without restricting the conductor or the human's own sessions (`PreToolUse` hook on `Bash`, MCP tools and `Skill`).

## Requirements

### Requirement: Applies to workers only
The guard SHALL act on `Bash` tool calls, on MCP tool calls (`mcp__<server>__<tool>`) and on `Skill` tool calls only when the hook input identifies the Bobbin worker through `agent_type`. Calls from the main session SHALL always be allowed.

#### Scenario: Conductor commits
- **WHEN** the main session runs `git commit`
- **THEN** the guard allows it

#### Scenario: Conductor uses any MCP server
- **WHEN** the main session calls `mcp__slack__send_message`
- **THEN** the guard allows it, whatever `bobbin.yaml` lists

#### Scenario: Conductor uses any skill
- **WHEN** the main session calls the skill `bobbin:planning`
- **THEN** the guard allows it, whatever `bobbin.yaml` lists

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
The guard SHALL be documented as a guard and not a security boundary: it matches the command text of `Bash` calls and cannot stop a worker that runs git through another program, a script, another shell tool such as `PowerShell`, or a disguised command, and it limits which MCP tools a worker calls, not what an allowed tool does. The documentation SHALL say these gaps are accepted because workers need a shell and file tools to do their work.

#### Scenario: Documentation
- **WHEN** a user reads the section on limits in `docs/design.md`, which the README links
- **THEN** it lists these gaps, says why they are accepted, and says the boundary is the user's own account and the conductor's diff check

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

### Requirement: MCP calls limited to the allow-list
The guard SHALL allow a worker's MCP call only when it matches an entry of the top-level `mcp` list in the main checkout's `bobbin.yaml` (see project-config). Every other MCP call from a worker SHALL be blocked with a reason that names the tool, lists the allowed entries, and tells the worker to finish with `RESULT: blocked` if it needs the tool.

#### Scenario: Allowed server
- **WHEN** the list is `[context7]` and a worker calls `mcp__context7__query-docs`
- **THEN** the call is allowed

#### Scenario: Server not listed
- **WHEN** the list is `[context7]` and a worker calls `mcp__slack__send_message`
- **THEN** the call is blocked and the reason lists `context7`

#### Scenario: Other tool of a listed server
- **WHEN** the only entry is `github/get_file_contents` and a worker calls `mcp__github__create_pull_request`
- **THEN** the call is blocked

### Requirement: MCP check fails closed
When the MCP check itself fails, for example because `bobbin.yaml` cannot be read or is invalid, the guard SHALL block the worker's MCP call and show the error. The git check keeps failing open.

#### Scenario: Invalid config
- **WHEN** `bobbin.yaml` in the main checkout does not parse and a worker calls any MCP tool
- **THEN** the call is blocked and the reason shows the parse error

#### Scenario: Git check error
- **WHEN** the git check throws on an unusual command
- **THEN** that `Bash` call is allowed, as before

### Requirement: Skill calls limited to the allow-list
When the main checkout's `bobbin.yaml` sets a `skills.worker` list (see project-config), the guard SHALL allow a worker's `Skill` call only when the skill name matches an entry exactly. It SHALL block every other call with a reason that names the skill, lists the allowed entries, and tells the worker to finish with `RESULT: blocked` if it needs the skill. Without the list, the guard SHALL allow every named skill except `bobbin:` skills.

#### Scenario: Allowed skill
- **WHEN** `skills.worker` is `[db-migration]` and a worker calls the skill `db-migration`
- **THEN** the call is allowed

#### Scenario: Skill not listed
- **WHEN** `skills.worker` is `[db-migration]` and a worker calls the skill `ce-commit`
- **THEN** the call is blocked and the reason lists `db-migration`

#### Scenario: No list
- **WHEN** `bobbin.yaml` has no `skills.worker` list and a worker calls the skill `db-migration`
- **THEN** the call is allowed

#### Scenario: Empty list
- **WHEN** `skills.worker` is `[]` and a worker calls any skill
- **THEN** the call is blocked and the reason says that `bobbin.yaml` allows no skills for workers

#### Scenario: Call without a skill name
- **WHEN** a worker's `Skill` call has no skill name
- **THEN** the call is blocked, with or without a list

### Requirement: Bobbin skills always blocked
The guard SHALL block every `Skill` call of a worker whose skill name starts with `bobbin:`, even when `bobbin.yaml` is invalid, so a worker cannot start a run, plan stories or write `bobbin.yaml`.

#### Scenario: Worker starts a run
- **WHEN** a worker calls the skill `bobbin:conductor`
- **THEN** the call is blocked and the reason says that workers never run Bobbin skills

### Requirement: Skill check fails closed
When the skill check itself fails, for example because `bobbin.yaml` cannot be read or is invalid, the guard SHALL block the worker's `Skill` call and show the error.

#### Scenario: Invalid config
- **WHEN** the main checkout's `bobbin.yaml` has a YAML error and a worker calls a skill
- **THEN** the call is blocked and the reason shows the error

### Requirement: Declared limits for skills
The documentation SHALL say that workers may call any skill except `bobbin:` skills unless `skills.worker` is set, and that the guard does not check what a skill does. It SHALL say that a skill's own subagent is not the Bobbin worker, so the guard does not check that subagent's calls. It SHALL say this gap is accepted and that the boundary is the conductor's diff check.

#### Scenario: Documentation
- **WHEN** a user reads the section on limits in `docs/design.md`, which the README links
- **THEN** it lists the skill gaps next to the git and MCP gaps, says why they are accepted, and shows how to set the limit
