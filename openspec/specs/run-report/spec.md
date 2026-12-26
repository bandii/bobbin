# run-report Specification

## Purpose

Gives the human numbers about a Bobbin run (progress, attempts, retries, escalations, verification failures, tokens and time) without Bobbin keeping its own log. The numbers come from what Claude Code already records in its session transcripts, and from git.

## Requirements

### Requirement: Report command
`/bobbin:report <change>` SHALL print a report for the change and SHALL change no file unless asked to save it. It SHALL work during a run, after a run, and after the epic branch was merged. It SHALL give the same report when it runs from the main checkout or from one of its worktrees.

#### Scenario: Report printed
- **WHEN** the user runs `/bobbin:report add-upload`
- **THEN** the report is printed in the session and no file changes

#### Scenario: Unknown change
- **WHEN** the change does not exist and no transcript mentions a run of it
- **THEN** the command says so and lists the changes it knows

#### Scenario: Run from a worktree
- **WHEN** the user runs `/bobbin:report add-upload` in a session whose folder is `.bobbin/epics/add-upload`
- **THEN** the report reads the transcripts and `tasks.md` of the main checkout and shows the same numbers as from the main checkout

### Requirement: Sources
The report SHALL read the change's `tasks.md`, git history (commits with a `Story:` trailer for the change), existing story worktrees, and the Claude Code transcripts of this repository: the conductor sessions that ran the change, through `/bobbin:run <change>` or `/bobbin:go`, and their worker subagent transcripts. A worker transcript SHALL be linked to its story by the `STORY: <id>` line in its instructions or result. The worker instructions SHALL contain that line with the real story ID.

#### Scenario: Worker attempts found
- **WHEN** story `add-upload.parser` took two worker attempts and one escalator attempt
- **THEN** the report finds three worker transcripts for that story and the model each one used

#### Scenario: Worker without a result block
- **WHEN** a worker for `add-upload.parser` stopped before it wrote its result block
- **THEN** the report still counts it as an attempt of `add-upload.parser`, because its instructions contain `STORY: add-upload.parser`

#### Scenario: Single story without a key
- **WHEN** change `fix-login` has one story without a `Story:` line, so its story ID is `fix-login`
- **THEN** its worker counts as an attempt of `fix-login`, and its run time counts as workers building and not as waiting

#### Scenario: Other sessions ignored
- **WHEN** the repository has sessions that never ran `/bobbin:run add-upload`, and subagents that are not Bobbin workers
- **THEN** their tokens and time are not part of the report for `add-upload`

#### Scenario: Message counted once
- **WHEN** a transcript stores one model response as several lines with the same message ID
- **THEN** the tokens of that response are counted once

### Requirement: Story numbers
For each story the report SHALL show: state (done, running, to do), attempts, models used and whether it was escalated, failed verifications (gate blocks), flaky reruns, input, output and cache tokens per model, and wall-clock time. A worker attempt SHALL be timed from its instructions to its last transcript line, and the story time SHALL leave out time spent waiting for the human. Flaky reruns SHALL be marked "not recorded" when no transcript holds the tier result of that story.

#### Scenario: Escalated story
- **WHEN** a story was finished by the escalator model
- **THEN** its row shows the attempt count, both models and that it was escalated

#### Scenario: Gate blocks counted
- **WHEN** the verify gate blocked a worker of `add-upload.parser` twice before it passed
- **THEN** the story row shows two failed verifications

#### Scenario: Flaky reruns not recorded
- **WHEN** the conductor never read the output of the tier runs of a story into its transcript
- **THEN** the story row shows flaky reruns as "not recorded" and not as zero

#### Scenario: Lines before the instructions
- **WHEN** a worker transcript holds answers of the human, copied in with timestamps minutes before the worker received its instructions
- **THEN** that attempt is timed from its instructions, so a worker that worked 21 seconds shows 21 seconds

### Requirement: Run totals
For the change the report SHALL show: stories done out of total, first-attempt pass rate, escalation rate, fix stories and red-epic episodes, questions asked of the human, total tokens per model, number of sessions and total wall-clock time. Next to the wall-clock time it SHALL show the time spent waiting for the human and the active time.

#### Scenario: Totals
- **WHEN** a change has six stories, five passed on the first attempt and one was escalated
- **THEN** the totals show 6/6 done, a first-attempt pass rate of 83% and an escalation rate of 17%

#### Scenario: Total tokens per model
- **WHEN** the conductor used 1,000 input tokens of `claude-opus-5-6` and the workers used 2,000 input tokens of the same model
- **THEN** the report shows both numbers and a total of 3,000 input tokens for `claude-opus-5-6`

#### Scenario: New model version
- **WHEN** a transcript used a model version that came out after the plugin
- **THEN** the report shows its tokens under its model ID, like those of any other model

### Requirement: Missing transcripts
When transcripts of a run are no longer on disk, the report SHALL say which sessions or stories are missing, show the numbers it can still get from git and `tasks.md`, and mention Claude Code's transcript retention setting.

#### Scenario: Old run
- **WHEN** the conductor session of an earlier run was cleaned up by Claude Code
- **THEN** the report marks those numbers as missing and still shows story states from `tasks.md` and git

### Requirement: Saved report
When the user asks to save, the report SHALL be written as Markdown to `openspec/changes/<change>/bobbin-report.md`, so it is archived together with the change.

#### Scenario: Save
- **WHEN** the user runs `/bobbin:report add-upload --save`
- **THEN** `openspec/changes/add-upload/bobbin-report.md` contains the printed report and the date

### Requirement: Run time
Wall-clock time SHALL count only the run: in each session, from the `/bobbin:run <change>` prompt, or from the conductor skill call when `/bobbin:go` starts the run, to the end of the last script call or worker of that change. Time spent waiting for the human SHALL be the time in which the session waited for an answer or the next prompt while no worker or check of the run was running. Active time SHALL be the wall-clock time minus that wait.

#### Scenario: Work before and after the run
- **WHEN** a session planned the change for 9 minutes before `/bobbin:run add-upload`, and went on with other work after the run finished
- **THEN** neither the planning nor the later work is part of the wall-clock time, and the report gives the same times each time it runs

#### Scenario: Waiting for an answer
- **WHEN** the conductor asked a question, no worker or check ran, and the human answered 2 minutes later
- **THEN** the 2 minutes count as waiting for the human and not as active time

#### Scenario: Worker runs during a question
- **WHEN** a worker kept running while a question was open for 2 minutes
- **THEN** the time the worker ran counts as active time and not as waiting

#### Scenario: Idle until the next prompt
- **WHEN** the conductor ended its turn with nothing running, and the human typed the next prompt for the run 4 minutes later
- **THEN** the 4 minutes count as waiting for the human

### Requirement: Time split
The report SHALL show the run times in a Time section of their own. It SHALL split the active time into three parts that add up to it: workers building (a worker of the change ran), checks only (a `tier.js` check of the change ran and no worker did), and conductor alone (the rest). For story checks (component) and full-suite checks it SHALL show the number of runs, their summed time and the longest run. A check is timed from its call to its result, or to its notification when it ran in the background. Sessions without the timing data SHALL show only wall-clock, waiting and active time.

#### Scenario: Checks run one after another
- **WHEN** workers built for 3 minutes in all, and the conductor then ran a component check and a full-suite check of 2 minutes each after every merge
- **THEN** the Time section shows most of the active time as checks only, with the number of runs and the longest run of each kind

### Requirement: Context per step
The report SHALL show, for the conductor and for the workers, the number of model calls, the smallest context of a call and the average context of a call. The context of a call SHALL be its input tokens plus its cache writes plus its cache reads. A response stored as several transcript lines SHALL count as one call.

#### Scenario: Conductor context
- **WHEN** the conductor session has three calls with contexts of 80,000, 85,000 and 90,000 tokens
- **THEN** the report shows 3 calls, a smallest context of 80,000 and an average context of 85,000 for the conductor

#### Scenario: No transcripts
- **WHEN** no conductor session of the change is found
- **THEN** the section shows the numbers as missing and shows no tip

### Requirement: Tip for a large context
When the smallest conductor context is above 50,000 tokens, the report SHALL add a tip under the section. The tip SHALL name that size and tell the user to turn off plugins and MCP servers the run does not need, with `/plugin` and `/mcp`, before the next run. Bobbin SHALL NOT change any setting for this.

#### Scenario: Large context
- **WHEN** the smallest conductor context is 82,000 tokens
- **THEN** the report shows a tip that each conductor step re-reads at least 82,000 tokens and names `/plugin` and `/mcp`

#### Scenario: Small context
- **WHEN** the smallest conductor context is 30,000 tokens
- **THEN** the report shows the section and no tip

#### Scenario: Tip in the saved report
- **WHEN** the user runs `/bobbin:report add-upload --save` and the smallest conductor context is 82,000 tokens
- **THEN** `openspec/changes/add-upload/bobbin-report.md` holds the section and the tip

### Requirement: Landing calls in the report
The report SHALL read a landing call like the checks inside it. Its tier 2 and tier 3 results SHALL count as story checks and full-suite checks, timed by the run time in each result. Their flaky reruns SHALL count for the story. A landing call that failed at tier 3 SHALL count as a red full run.

#### Scenario: One landing call
- **WHEN** a landing call of `add-upload.parser` ran tier 2 for 2 seconds and tier 3 for 80 seconds, and both passed
- **THEN** the Time section shows one story check of 2 seconds and one full-suite check of 80 seconds

#### Scenario: Flaky step inside a landing call
- **WHEN** the tier 2 `test` step of `add-upload.parser` passed only on its rerun inside a landing call
- **THEN** the story row shows one flaky rerun

#### Scenario: Landing call that fails at tier 2
- **WHEN** a landing call of `add-upload.parser` ends with stage `component`
- **THEN** the report counts no red full run for it

#### Scenario: Landing call time is check time
- **WHEN** a landing call ran for 90 seconds and no worker ran during it
- **THEN** the 90 seconds count as checks only in the time split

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

### Requirement: Failed verifications come from the block markers
The report SHALL count the failed verifications of a worker from the verify gate's block markers in that worker's transcript, wherever the host stores them. It SHALL count only markers with the agent ID of that worker, and each failure number once. It SHALL NOT depend on text that the host adds around the gate's message.

#### Scenario: Block inside a tool result
- **WHEN** Claude Code stores the gate's message as escaped text inside a tool result
- **THEN** the report counts the block

#### Scenario: Last block counts
- **WHEN** a worker is blocked three times and the third block uses up its budget
- **THEN** the report shows three failed verifications

#### Scenario: Block stored twice
- **WHEN** a transcript holds the same marker in two entries
- **THEN** the report counts one failed verification

#### Scenario: Marker of another worker
- **WHEN** a worker reads a file or output that holds a marker with another agent ID
- **THEN** the report does not count it
