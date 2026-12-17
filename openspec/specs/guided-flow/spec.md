# guided-flow Specification

## Purpose

Defines `/bobbin:go`, one command the user repeats to take a change from a source to the archive. Each call reads where the change stands from OpenSpec, `tasks.md` and git, does the next step by calling the existing OpenSpec skills and Bobbin commands, and stops at the next point that needs the human. It keeps no state of its own and bypasses no gate.

## Requirements

### Requirement: One command for the whole flow
The plugin SHALL provide `/bobbin:go [change | file | text]`. It SHALL run in the main session, because most of its steps ask the human. It SHALL keep no state file: every call SHALL work out the next step from the change's artifacts, `tasks.md`, git and the archive folder.

#### Scenario: Repeated call
- **WHEN** the change folder of `add-upload` is uncommitted and the user calls `/bobbin:go add-upload` twice
- **THEN** both calls show the diff, ask for a commit, and change nothing

#### Scenario: New session
- **WHEN** the user commits the change, opens a fresh session and calls `/bobbin:go add-upload`
- **THEN** it finds the next step without any record from the earlier session

### Requirement: Choosing the change
When the argument names an active change, `/bobbin:go` SHALL continue that change. When it names an existing file, or is other text, it SHALL use it as the source of a new change. With no argument it SHALL continue the only active change, ask which one when there are several, and ask for a source when there are none.

#### Scenario: Several active changes
- **WHEN** the user calls `/bobbin:go` and two changes are active
- **THEN** it lists both with their next step and asks which one to continue

#### Scenario: Source file
- **WHEN** the user calls `/bobbin:go docs/prd/upload.md` and no change has that name
- **THEN** it starts a new change from the file's content

#### Scenario: Archived change
- **WHEN** the argument names a change that is already archived
- **THEN** it says so and does nothing else

### Requirement: Sources
The first version SHALL accept typed text and local files as the source of a new change. It SHALL NOT fetch from external trackers; those are a separate idea.

#### Scenario: Typed description
- **WHEN** the user calls `/bobbin:go "export orders as CSV"`
- **THEN** that text is the source of the proposal

### Requirement: Propose step
For a new change, or one whose planning artifacts are incomplete, `/bobbin:go` SHALL call OpenSpec's propose skill with the source. The change's `tasks.md` SHALL follow Bobbin's story format, guided by the rule that setup adds to the OpenSpec config.

#### Scenario: New change
- **WHEN** the source is new
- **THEN** OpenSpec's propose skill writes the change and `/bobbin:go` moves on to the story check

### Requirement: Story check
After proposing, and whenever the stories are missing or invalid, `/bobbin:go` SHALL run the story validator and offer the planning step of change-planning, with the same rules as inside `/bobbin:run`.

#### Scenario: Invalid stories after proposing
- **WHEN** the new `tasks.md` has a group without `Paths`
- **THEN** the problems are shown and the planning step is offered

### Requirement: Human commits the plan
When the change folder has uncommitted changes, `/bobbin:go` SHALL show the diff, ask the human to review and commit it, and stop. It SHALL NOT commit, and SHALL suggest calling `/bobbin:go` again, preferably in a fresh session, because the run needs the room.

#### Scenario: Proposal ready
- **WHEN** the change is proposed, its stories are valid, and the folder is uncommitted
- **THEN** `/bobbin:go` shows the diff, asks for a commit, and stops

### Requirement: Run step
When the change folder is committed, its stories are valid and not all done on the epic branch, `/bobbin:go` SHALL start `/bobbin:run <change>` in the current session, or resume it when the epic branch exists. All of `/bobbin:run`'s rules, gates and dialogues SHALL apply unchanged.

#### Scenario: Ready to run
- **WHEN** the committed change has valid stories and no epic branch
- **THEN** `/bobbin:go` starts the run

#### Scenario: Interrupted run
- **WHEN** the epic branch exists and some stories are not done
- **THEN** `/bobbin:go` resumes the run

### Requirement: Merge is the human's
When every story is done and the epic branch is not merged into the current branch, `/bobbin:go` SHALL say the epic is ready for review, suggest a pull request from `bobbin/<change>`, and stop. It SHALL NOT merge the epic branch.

#### Scenario: Epic waiting for review
- **WHEN** all stories are ticked on `bobbin/add-upload` and the branch is not merged
- **THEN** `/bobbin:go` points to the branch and stops

### Requirement: Archive step
When every story is ticked and the epic branch is merged or does not exist, `/bobbin:go` SHALL offer to save the report into the change folder, then call OpenSpec's archive skill and ask the human to commit the result. A change without valid Bobbin stories SHALL go to the story check, not to the archive. `archive-gate` sees only typed prompts, so `/bobbin:go` SHALL first run the same archive check as the gate and SHALL NOT archive while it reports a problem.

#### Scenario: Finished change
- **WHEN** the epic branch is merged and every story is ticked
- **THEN** `/bobbin:go` offers `/bobbin:report <change> --save`, archives the change, and asks for a commit

#### Scenario: Archive check fails
- **WHEN** a story worktree of the change still exists
- **THEN** `/bobbin:go` shows the gate's problem and does not archive

#### Scenario: Ticked change without stories
- **WHEN** every task of a change is ticked but its `tasks.md` has no `Paths:` lines
- **THEN** `/bobbin:go` shows the story problems and offers the planning step instead of archiving

### Requirement: Calls what exists
`/bobbin:go` SHALL do its steps by calling OpenSpec's skills and Bobbin's commands, and SHALL NOT copy their logic. It SHALL find OpenSpec's propose and archive skills by the names the tested OpenSpec version installs, and SHALL stop with a clear message when one is missing.

#### Scenario: OpenSpec skill missing
- **WHEN** OpenSpec's propose skill is not installed
- **THEN** `/bobbin:go` names the missing skill and points to the installer

### Requirement: Headless calls
In a headless session `/bobbin:go` SHALL do no more than the next step and SHALL stop at the first point it would otherwise ask the human, with a summary of the state and the next step.

#### Scenario: Headless proposal
- **WHEN** `/bobbin:go "export orders as CSV"` runs in `claude -p`
- **THEN** the change is proposed and checked, and the session ends asking for a review and commit
