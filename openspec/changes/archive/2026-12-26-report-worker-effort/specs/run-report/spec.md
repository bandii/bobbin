# Spec Delta

## ADDED Requirements

### Requirement: Context table
The report SHALL have one table that shows what fills the context of the workers and of the conductor. Each row SHALL name the role, the item, how often it was used, how often it failed, the average tokens of one use, and its share of the role's context. The context of a role SHALL be the sum of the contexts of all its model calls. The report SHALL say that the sizes of tools and files are estimates.

#### Scenario: Table in a change report
- **WHEN** the workers of `add-upload` processed 1,000,000 context tokens, and results of the read tool make up 190,000 of them
- **THEN** the table has a row for the role worker and the item `read` with a share of 19%

#### Scenario: Saved report
- **WHEN** the user runs `/bobbin:report add-upload --save`
- **THEN** the saved file holds the table

#### Scenario: No transcripts
- **WHEN** no conductor session of the change is found
- **THEN** the report shows the table as missing

### Requirement: Starting context row
The table SHALL always show the starting context of each role as its first row. The starting context of a session SHALL be the context of its first model call. Its share SHALL count it once for every model call of that session, but never more than the context of that call.

#### Scenario: Starting context of a worker
- **WHEN** one worker starts with 30,000 tokens and makes calls of 30,000, 50,000 and 70,000 tokens
- **THEN** the starting context has a share of 60%

### Requirement: Share of a tool or file
The share of a tool or file SHALL count the size of each result once for every later model call that still carried it. A result SHALL NOT count for calls after a compaction of its session.

#### Scenario: Early and late read
- **WHEN** a worker reads one file before its last ten calls and an equally large file before its last call
- **THEN** the first file has ten times the share of the second

#### Scenario: Compacted session
- **WHEN** a session reads a file, makes two calls, is compacted and makes five more calls
- **THEN** the file counts for two calls

### Requirement: Same tool names on both hosts
The table SHALL use the names `read`, `search`, `edit`, `write`, `start worker` and `question` for the tools of either host. It SHALL show a shell command as `shell: <program>` without its arguments, and a call of a Bobbin script as `Bobbin scripts`. Any other tool SHALL keep its own name.

#### Scenario: Test command
- **WHEN** a worker runs `cd app && npm test -- --token abc`
- **THEN** the table counts it as `shell: npm` and shows no other part of the command

#### Scenario: Bobbin script
- **WHEN** the conductor calls `tier.js land` from the installed plugin
- **THEN** the table counts it as `Bobbin scripts`

### Requirement: File rows
A file row SHALL count the reads of that file as uses, and all failed read, edit and write calls on it as failures. The path SHALL be relative to the repository, and a file in a worktree SHALL count as the same file in the main checkout. The planning files of a change SHALL be shown as `design.md of the change`, and so on. A file outside the repository, or in `.bobbin/` but not in a worktree, SHALL have no row.

#### Scenario: Same file in two worktrees
- **WHEN** workers read `src/config.js` in the worktrees of three stories
- **THEN** the table has one row `src/config.js` with 3 uses

#### Scenario: Design files of two changes
- **WHEN** the view over all runs covers reads of the `design.md` of two changes
- **THEN** one row `design.md of the change` counts both

#### Scenario: File outside the repository
- **WHEN** a worker reads a file in the temporary folder of the user
- **THEN** the read counts in the row `read`, and the report does not show the path

### Requirement: Failures in the context table
The table SHALL show failures for every tool except shell commands. For shell commands and Bobbin scripts it SHALL show `-`, because a failing test is a normal step of a worker.

#### Scenario: Edit that does not match
- **WHEN** workers have ten failed edits, all in `src/report.js`
- **THEN** the rows `edit` and `src/report.js` both show 10 failures

#### Scenario: Failing test
- **WHEN** a worker runs a test command that exits with 1
- **THEN** its row shows `-` as failures

### Requirement: Only rows that matter
Next to the starting context, the table SHALL show a tool or file only when its share is 1% or more, or when it failed three or more times. It SHALL show at most five tools and five files per role, the largest share first. When a role has no such row, the report SHALL say so in one line.

#### Scenario: Often used but small
- **WHEN** a tool was used 400 times and has a share of 0.4% without a failure
- **THEN** the table does not show it

#### Scenario: Small but failing
- **WHEN** a file has a share of 0.8% and ten failed edits
- **THEN** the table shows it

#### Scenario: Nothing stands out
- **WHEN** no tool or file of the conductor reaches a limit
- **THEN** the report says that no tool or file of the conductor stands out

### Requirement: Context table over all runs
`/bobbin:report --all` SHALL print the context table over every session of the repository that started a Bobbin worker. It SHALL name the number of workers, changes and sessions, and the first and last date. It SHALL change no file. It SHALL refuse a change name or `--save` next to `--all`.

#### Scenario: All runs
- **WHEN** the sessions of three changes are on disk and the user runs `/bobbin:report --all`
- **THEN** one table covers all their workers and conductors, and the report names 3 changes

#### Scenario: No run found
- **WHEN** no session started a Bobbin worker
- **THEN** the command says that it found no run

#### Scenario: Save with all runs
- **WHEN** the user runs `/bobbin:report --all --save`
- **THEN** the command shows its usage and writes no file

### Requirement: Total rows only for several models
The tables "Tokens" and "Tokens per story" SHALL show a `total` row for a source or story only when it used two or more models.

#### Scenario: One model
- **WHEN** the workers used only `claude-sonnet-5-5`
- **THEN** the table shows one row for the workers and no `total` row for them

#### Scenario: Two models
- **WHEN** a story used `claude-sonnet-5-5` and then `claude-opus-5-5`
- **THEN** the table shows a row for each model and one `total` row
