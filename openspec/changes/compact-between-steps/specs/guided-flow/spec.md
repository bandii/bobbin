# guided-flow Specification

## ADDED Requirements

### Requirement: Pause line
At a pause point, the last line of `/bobbin:go` SHALL be the line that the go script returns for that step. The line SHALL name the command to continue with. It SHALL also say that it is safe to compact, unless `compact` is `false`. The two pause points are the steps `commit` and `review`. No other step SHALL return the line.

#### Scenario: Line at the written plan
- **WHEN** the step of `add-upload` is `commit`
- **THEN** the last line is `Safe to compact: the plan is written. Continue with /bobbin:go add-upload`

#### Scenario: No line during a run
- **WHEN** the step of `add-upload` is `run`
- **THEN** the result of the go script has no pause line

### Requirement: Report saved before the review
At the review step, `/bobbin:go` SHALL save the report into the change folder before it ends the call, without asking. It SHALL write the file again only when the same call finished a run. Otherwise it SHALL keep a report that is already there, because a compacted session can hold less data. When saving fails, it SHALL say so and go on.

#### Scenario: Run finished
- **WHEN** the run of `add-upload` ends with every story merged
- **THEN** the report is saved in `openspec/changes/add-upload/bobbin-report.md` before the session is compacted

#### Scenario: Review step called again
- **WHEN** the user calls `/bobbin:go add-upload` again before the merge, and the report is already saved
- **THEN** the file does not change

## MODIFIED Requirements

### Requirement: One command for the whole flow
The plugin SHALL provide `/bobbin:go [change | file | text]`. It SHALL run in the main session, because most of its steps ask the human. It SHALL keep no state file: every call SHALL work out the next step from the change's artifacts, `tasks.md`, git and the archive folder. After each step it SHALL work out the next step again and go on, until a step ends the call, a pause point is reached, or the human chooses to stop.

#### Scenario: Repeated call
- **WHEN** the change folder of `add-upload` is uncommitted and the user calls `/bobbin:go add-upload` twice
- **THEN** both calls show the diff, ask for a commit, and change nothing

#### Scenario: New session
- **WHEN** the user commits the change, opens a fresh session and calls `/bobbin:go add-upload`
- **THEN** it finds the next step without any record from the earlier session

#### Scenario: One call from source to run
- **WHEN** the user calls `/bobbin:go "export orders as CSV"`, and the stories are valid
- **THEN** the call ends at the pause point for the written plan, and after the commit `/bobbin:go` starts the run

### Requirement: Human commits the plan
When the change folder has uncommitted changes, `/bobbin:go` SHALL show the diff and ask the human to review and commit it. It SHALL NOT commit. It SHALL end the call with the pause line and ask no question. A saved `bobbin-report.md` in the change folder SHALL NOT count as an uncommitted change.

#### Scenario: Proposal ready
- **WHEN** the change is proposed, its stories are valid, and the folder is uncommitted
- **THEN** `/bobbin:go` shows the diff, asks for a commit, and ends with the pause line

#### Scenario: Continue after commit
- **WHEN** the human commits the folder and types `/bobbin:go add-upload` in the same session
- **THEN** `/bobbin:go` finds the `run` step and starts the run

#### Scenario: Continue without commit
- **WHEN** the human types `/bobbin:go add-upload` but the folder is still uncommitted
- **THEN** `/bobbin:go` shows the files that are still uncommitted and ends with the pause line again

#### Scenario: Stop for a fresh session
- **WHEN** the human commits the folder, opens a new session and types `/bobbin:go add-upload` there
- **THEN** `/bobbin:go` finds the `run` step, as in the old session

#### Scenario: Only the report is uncommitted
- **WHEN** the epic branch is merged, every story is ticked, and only `bobbin-report.md` is uncommitted
- **THEN** the step is `archive`

### Requirement: Merge is the human's
When every story is done and the epic branch is not merged into the current branch, `/bobbin:go` SHALL say the epic is ready for review and suggest a pull request from `bobbin/<change>`. It SHALL NOT merge the epic branch. It SHALL save the report, end the call with the pause line, and ask no question.

#### Scenario: Epic waiting for review
- **WHEN** all stories are ticked on `bobbin/add-upload` and the branch is not merged
- **THEN** `/bobbin:go` points to the branch and ends with the pause line

#### Scenario: Merged in the same session
- **WHEN** the human merges `bobbin/add-upload` and types `/bobbin:go add-upload`
- **THEN** `/bobbin:go` finds the `archive` step and goes on to the archive

#### Scenario: Not merged yet
- **WHEN** the human types `/bobbin:go add-upload` but the branch is not merged into the current branch
- **THEN** `/bobbin:go` says the merge is not found, reminds the human to pull the main branch, and ends with the pause line

### Requirement: Archive step
When every story is ticked and the epic branch is merged or does not exist, `/bobbin:go` SHALL offer to save the report when the change folder has none, then call OpenSpec's archive skill, run the cleanup step, and ask the human to commit the result. A change without valid Bobbin stories SHALL go to the story check, not to the archive. `archive-gate` sees only typed prompts, so `/bobbin:go` SHALL first run the same archive check as the gate and SHALL NOT archive while it reports a problem.

#### Scenario: Finished change
- **WHEN** the epic branch is merged and every story is ticked
- **THEN** `/bobbin:go` keeps the saved report, or offers to save one when there is none, archives the change, runs the cleanup step, and asks for a commit

#### Scenario: Archive check fails
- **WHEN** a story worktree of the change still exists
- **THEN** `/bobbin:go` shows the gate's problem and does not archive

#### Scenario: Squash merge blocks the archive
- **WHEN** the archive check reports only that `bobbin/add-upload` is not merged
- **THEN** `/bobbin:go` lists the files that differ and asks whether the branch was squash-merged; with yes, it runs the cleanup, checks again and goes on to the archive

#### Scenario: Ticked change without stories
- **WHEN** every task of a change is ticked but its `tasks.md` has no `Paths:` lines
- **THEN** `/bobbin:go` shows the story problems and offers the planning step instead of archiving
