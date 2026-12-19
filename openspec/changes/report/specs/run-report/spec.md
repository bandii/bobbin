# Spec Delta

## MODIFIED Requirements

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
The report SHALL read the change's `tasks.md`, git history (commits with a `Story:` trailer for the change), existing story worktrees, and the Claude Code transcripts of this repository: the conductor sessions that ran `/bobbin:run <change>` and their worker subagent transcripts. A worker transcript SHALL be linked to its story by the `STORY: <id>` line in its instructions or result. The worker instructions SHALL contain that line with the real story ID.

#### Scenario: Worker attempts found
- **WHEN** story `add-upload.parser` took two worker attempts and one escalator attempt
- **THEN** the report finds three worker transcripts for that story and the model each one used

#### Scenario: Worker without a result block
- **WHEN** a worker for `add-upload.parser` stopped before it wrote its result block
- **THEN** the report still counts it as an attempt of `add-upload.parser`, because its instructions contain `STORY: add-upload.parser`

#### Scenario: Other sessions ignored
- **WHEN** the repository has sessions that never ran `/bobbin:run add-upload`, and subagents that are not Bobbin workers
- **THEN** their tokens and time are not part of the report for `add-upload`

#### Scenario: Message counted once
- **WHEN** a transcript stores one model response as several lines with the same message ID
- **THEN** the tokens of that response are counted once

### Requirement: Story numbers
For each story the report SHALL show: state (done, running, to do), attempts, models used and whether it was escalated, failed verifications (gate blocks), flaky reruns, input, output and cache tokens per model, and wall-clock time. Flaky reruns SHALL be marked "not recorded" when no transcript holds the tier result of that story.

#### Scenario: Escalated story
- **WHEN** a story was finished by the escalator model
- **THEN** its row shows the attempt count, both models and that it was escalated

#### Scenario: Gate blocks counted
- **WHEN** the verify gate blocked a worker of `add-upload.parser` twice before it passed
- **THEN** the story row shows two failed verifications

#### Scenario: Flaky reruns not recorded
- **WHEN** the conductor never read the output of the tier runs of a story into its transcript
- **THEN** the story row shows flaky reruns as "not recorded" and not as zero
