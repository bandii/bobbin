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
