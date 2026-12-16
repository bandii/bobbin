# run-report Specification

## Purpose

Gives the human numbers about a Bobbin run (progress, attempts, retries, escalations, verification failures, tokens, estimated cost and time) without Bobbin keeping its own log. The numbers come from what Claude Code already records in its session transcripts, and from git.

## Requirements

### Requirement: Report command
`/bobbin:report <change>` SHALL print a report for the change and SHALL change no file unless asked to save it. It SHALL work during a run, after a run, and after the epic branch was merged.

#### Scenario: Report printed
- **WHEN** the user runs `/bobbin:report add-upload`
- **THEN** the report is printed in the session and no file changes

#### Scenario: Unknown change
- **WHEN** the change does not exist and no transcript mentions a run of it
- **THEN** the command says so and lists the changes it knows

### Requirement: Sources
The report SHALL read the change's `tasks.md`, git history (commits with a `Story:` trailer for the change), existing story worktrees, and the Claude Code transcripts of this repository: the conductor sessions that ran `/bobbin:run <change>` and their worker subagent transcripts. A worker transcript SHALL be linked to its story by the `STORY: <id>` line in its instructions or result.

#### Scenario: Worker attempts found
- **WHEN** story `add-upload.parser` took two worker attempts and one escalator attempt
- **THEN** the report finds three worker transcripts for that story and the model each one used

### Requirement: Story numbers
For each story the report SHALL show: state (done, running, to do), attempts, models used and whether it was escalated, failed verifications (gate blocks), flaky reruns, input, output and cache tokens per model, and wall-clock time.

#### Scenario: Escalated story
- **WHEN** a story was finished by the escalator model
- **THEN** its row shows the attempt count, both models and that it was escalated

### Requirement: Run totals
For the change the report SHALL show: stories done out of total, first-attempt pass rate, escalation rate, fix stories and red-epic episodes, questions asked of the human, total tokens per model, estimated cost, number of sessions and total wall-clock time.

#### Scenario: Totals
- **WHEN** a change has six stories, five passed on the first attempt and one was escalated
- **THEN** the totals show 6/6 done, a first-attempt pass rate of 83% and an escalation rate of 17%

### Requirement: Estimated cost
The report SHALL compute cost from token counts and the prices in the plugin's `models.json`, SHALL label it as an estimate with the date of the price table, and SHALL show tokens without cost for a model the table does not know.

#### Scenario: Unknown model price
- **WHEN** a transcript used a model missing from the price table
- **THEN** its tokens are shown and its cost is marked unknown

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
