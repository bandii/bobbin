# guided-flow Specification

## Purpose

Defines `/bobbin:go`, one command that takes a change from a source to the archive. A call reads where the change stands from OpenSpec, `tasks.md` and git, and does the next step by calling the existing OpenSpec skills and Bobbin commands. It goes on step by step and asks the human where it needs a commit, a review or a decision. The user can stop at any point and call it again later. It keeps no state of its own and bypasses no gate.

## Requirements

### Requirement: One command for the whole flow
The plugin SHALL provide `/bobbin:go [change | file | text]`. It SHALL run in the main session, because most of its steps ask the human. It SHALL keep no state file: every call SHALL work out the next step from the change's artifacts, `tasks.md`, git and the archive folder. After each step it SHALL work out the next step again and go on, until a step ends the call or the human chooses to stop.

#### Scenario: Repeated call
- **WHEN** the change folder of `add-upload` is uncommitted and the user calls `/bobbin:go add-upload` twice
- **THEN** both calls show the diff, ask for a commit, and change nothing

#### Scenario: New session
- **WHEN** the user commits the change, opens a fresh session and calls `/bobbin:go add-upload`
- **THEN** it finds the next step without any record from the earlier session

#### Scenario: One call from source to run
- **WHEN** the user calls `/bobbin:go "export orders as CSV"`, the stories are valid, and the user commits when asked and answers "continue here"
- **THEN** the same call goes on from the proposal to the run without a new `/bobbin:go`

### Requirement: Choosing the change
When the argument names an active change, `/bobbin:go` SHALL continue that change. When it names an existing file, or is other text, it SHALL use it as the source of a new change. With no argument it SHALL continue the only active change, ask which one when there are several, and ask for a source when there are none. When the argument names an archived change, it SHALL say so, and offer the cleanup step when the change left something behind.

#### Scenario: Several active changes
- **WHEN** the user calls `/bobbin:go` and two changes are active
- **THEN** it lists both with their next step and asks which one to continue

#### Scenario: Source file
- **WHEN** the user calls `/bobbin:go docs/prd/upload.md` and no change has that name
- **THEN** it starts a new change from the file's content

#### Scenario: Archived change
- **WHEN** the argument names a change that is already archived and left nothing behind
- **THEN** it says so and does nothing else

#### Scenario: Archived change with leftovers
- **WHEN** the argument names an archived change whose epic worktree still exists
- **THEN** it says the change is archived, lists the leftovers and offers the cleanup step

### Requirement: Sources
The first version SHALL accept typed text and local files as the source of a new change. It SHALL NOT fetch from external trackers; users can read them with their own skills.

#### Scenario: Typed description
- **WHEN** the user calls `/bobbin:go "export orders as CSV"`
- **THEN** that text is the source of the proposal

### Requirement: Propose step
For a new change, or one whose planning artifacts are incomplete, `/bobbin:go` SHALL call OpenSpec's propose skill with the source. The change's `tasks.md` SHALL follow Bobbin's story format, guided by the rule that setup adds to the OpenSpec config.

#### Scenario: New change
- **WHEN** the source is new
- **THEN** OpenSpec's propose skill writes the change and `/bobbin:go` moves on to the story check

### Requirement: Config check
Before the story check, `/bobbin:go` SHALL validate `bobbin.yaml`. When the file is missing or invalid, it SHALL show the errors, point to `/bobbin:setup` or to the file, and end. It SHALL NOT offer the planning step for a config error, and it SHALL NOT edit `bobbin.yaml`.

#### Scenario: Typo in bobbin.yaml
- **WHEN** a component in `bobbin.yaml` has a step whose `cmd` is a string, and the user calls `/bobbin:go add-upload`
- **THEN** the step is `config`, the error is shown, the planning step is not offered, and the call ends

#### Scenario: Unowned file does not stop the flow
- **WHEN** every story of `add-upload` is ticked, the epic branch is merged, and the tracked file `assets/logo.png` belongs to no component
- **THEN** the step is `archive`

### Requirement: Story check
After proposing, and whenever the stories are missing or invalid, `/bobbin:go` SHALL run the story validator and offer the planning step of change-planning, with the same rules as inside `/bobbin:run`. The story check SHALL run only when `bobbin.yaml` is valid.

#### Scenario: Invalid stories after proposing
- **WHEN** the new `tasks.md` has a group without `Paths`
- **THEN** the problems are shown and the planning step is offered

### Requirement: Human commits the plan
When the change folder has uncommitted changes, `/bobbin:go` SHALL show the diff and ask the human to review and commit it. It SHALL NOT commit. It SHALL ask whether to continue in this session or to stop for a fresh session, because the run needs the room. With "continue" it SHALL check the folder again. With "stop" it SHALL end and suggest `/bobbin:go <change>` in a fresh session.

#### Scenario: Proposal ready
- **WHEN** the change is proposed, its stories are valid, and the folder is uncommitted
- **THEN** `/bobbin:go` shows the diff, asks for a commit, and asks whether to continue here or stop

#### Scenario: Continue after commit
- **WHEN** the human commits the folder and answers "continue here"
- **THEN** `/bobbin:go` finds the `run` step and starts the run in the same session

#### Scenario: Continue without commit
- **WHEN** the human answers "continue here" but the folder is still uncommitted
- **THEN** `/bobbin:go` shows the files that are still uncommitted and asks again

#### Scenario: Stop for a fresh session
- **WHEN** the human answers "stop"
- **THEN** `/bobbin:go` ends and suggests `/bobbin:go <change>` in a fresh session

### Requirement: Run step
When the change folder is committed, its stories are valid and not all done on the epic branch, `/bobbin:go` SHALL start `/bobbin:run <change>` in the current session, or resume it when the epic branch exists. All of `/bobbin:run`'s rules, gates and dialogues SHALL apply unchanged. When the run finishes with the epic ready for review, `/bobbin:go` SHALL work out the next step again. When the run ends in any other way, `/bobbin:go` SHALL end too.

#### Scenario: Ready to run
- **WHEN** the committed change has valid stories and no epic branch
- **THEN** `/bobbin:go` starts the run

#### Scenario: Interrupted run
- **WHEN** the epic branch exists and some stories are not done
- **THEN** `/bobbin:go` resumes the run

#### Scenario: Run finished
- **WHEN** the conductor reports that `bobbin/add-upload` is ready for review
- **THEN** `/bobbin:go` works out the next step and reaches the review step in the same call

#### Scenario: Run stopped
- **WHEN** the human chooses "Stop" in a conductor dialogue
- **THEN** `/bobbin:go` ends with the conductor's summary and does not start another step

### Requirement: Merge is the human's
When every story is done and the epic branch is not merged into the current branch, `/bobbin:go` SHALL say the epic is ready for review and suggest a pull request from `bobbin/<change>`. It SHALL NOT merge the epic branch. It SHALL ask whether the human merged it or wants to stop. With "merged" it SHALL work out the next step again. With "stop" it SHALL end.

#### Scenario: Epic waiting for review
- **WHEN** all stories are ticked on `bobbin/add-upload` and the branch is not merged
- **THEN** `/bobbin:go` points to the branch and asks whether it is merged or to stop

#### Scenario: Merged in the same session
- **WHEN** the human merges `bobbin/add-upload` and answers "merged"
- **THEN** `/bobbin:go` finds the `archive` step and goes on to the archive

#### Scenario: Not merged yet
- **WHEN** the human answers "merged" but the branch is not merged into the current branch
- **THEN** `/bobbin:go` says the merge is not found, reminds the human to pull the main branch, and asks again

### Requirement: Archive step
When every story is ticked and the epic branch is merged or does not exist, `/bobbin:go` SHALL offer to save the report into the change folder, then call OpenSpec's archive skill, run the cleanup step, and ask the human to commit the result. A change without valid Bobbin stories SHALL go to the story check, not to the archive. `archive-gate` sees only typed prompts, so `/bobbin:go` SHALL first run the same archive check as the gate and SHALL NOT archive while it reports a problem.

#### Scenario: Finished change
- **WHEN** the epic branch is merged and every story is ticked
- **THEN** `/bobbin:go` offers `/bobbin:report <change> --save`, archives the change, runs the cleanup step, and asks for a commit

#### Scenario: Archive check fails
- **WHEN** a story worktree of the change still exists
- **THEN** `/bobbin:go` shows the gate's problem and does not archive

#### Scenario: Squash merge blocks the archive
- **WHEN** the archive check reports only that `bobbin/add-upload` is not merged
- **THEN** `/bobbin:go` lists the files that differ and asks whether the branch was squash-merged; with yes, it runs the cleanup, checks again and goes on to the archive

#### Scenario: Ticked change without stories
- **WHEN** every task of a change is ticked but its `tasks.md` has no `Paths:` lines
- **THEN** `/bobbin:go` shows the story problems and offers the planning step instead of archiving

### Requirement: Calls what exists
`/bobbin:go` SHALL do its steps by calling OpenSpec's skills and Bobbin's commands, and SHALL NOT copy their logic. It SHALL find OpenSpec's propose and archive skills by the names the tested OpenSpec version installs, and SHALL stop with a clear message when one is missing.

#### Scenario: OpenSpec skill missing
- **WHEN** OpenSpec's propose skill is not installed
- **THEN** `/bobbin:go` names the missing skill and points to `/bobbin:setup`, which offers to install it

### Requirement: Headless calls
In a headless session `/bobbin:go` SHALL do no more than the next step and SHALL stop at the first point it would otherwise ask the human, with a summary of the state and the next step.

#### Scenario: Headless proposal
- **WHEN** `/bobbin:go "export orders as CSV"` runs in `claude -p`
- **THEN** the change is proposed and checked, and the session ends asking for a review and commit

### Requirement: Cleanup step
After the archive, `/bobbin:go` SHALL remove what the change's run left behind: the epic worktree and branch, leftover story worktrees and branches, and gate files. It SHALL do this only through the epic script. It SHALL remove without asking only when the epic script needs no `--force` (see "Epic cleanup" in epic-execution). Otherwise it SHALL show the reasons and the files that differ, and ask first.

#### Scenario: Merged epic
- **WHEN** `bobbin/add-upload` is merged into the current branch and the change is archived
- **THEN** `/bobbin:go` removes `.bobbin/epics/add-upload`, the branch `bobbin/add-upload` and the change's gate files, and names what it removed

#### Scenario: Epic not merged, or squash-merged
- **WHEN** `bobbin/add-upload` is not an ancestor of the current branch
- **THEN** `/bobbin:go` lists the files that differ from the current branch and asks before it removes anything

#### Scenario: Nothing left
- **WHEN** the change has no epic worktree, epic branch, story worktree or gate file
- **THEN** `/bobbin:go` says nothing about cleanup

### Requirement: Lessons before the archive
At the archive step, `/bobbin:go` SHALL ask about the change's parked lesson lines before it saves the report and archives, as the `lessons-learned` capability describes. Its commit request SHALL include `openspec/lessons.md` when it changed. Parked lines SHALL NOT block the archive. A headless call SHALL leave them parked and say so.

#### Scenario: Parked lessons before the archive
- **WHEN** the change is ready to archive and `.bobbin/lessons/<change>.md` holds two lines
- **THEN** `/bobbin:go` asks about each line, writes the added lines to `openspec/lessons.md`, archives, and asks the human to commit the report, the archive and `openspec/lessons.md` together

#### Scenario: Archive without asking about lessons
- **WHEN** the human archives the change with OpenSpec's archive skill directly, while lines are parked
- **THEN** the archive is not blocked, and the next cleanup removes the parked lines

#### Scenario: No parked lessons
- **WHEN** the change is ready to archive and has no parked lines
- **THEN** `/bobbin:go` says nothing about lessons and goes on to the report
