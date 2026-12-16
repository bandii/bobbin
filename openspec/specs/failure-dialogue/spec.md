# failure-dialogue Specification

## Purpose

Makes the conductor a collaborator, not a silent runner: when work fails or something is off, it stops the affected work and asks the human what to do, in the same session.

## Requirements

### Requirement: Failed story question
When a story fails after all attempts, the conductor SHALL remove its worktree and ask the human to choose: retry with a note, edit or split the story, fix the spec and re-plan, skip it, or stop the run.

#### Scenario: Story fails
- **WHEN** the escalator's attempts are used and the story is still red
- **THEN** the human is asked for a decision with the story, the last failed stage and the attempts used

#### Scenario: Other stories continue
- **WHEN** a story has failed and other ready stories do not depend on it
- **THEN** those stories keep running while the question is open

### Requirement: Decisions are executed
The conductor SHALL act on the human's choice: retry starts fresh attempts with the note added; edit or split changes the story in `tasks.md` on the epic branch, shows the diff and commits it after approval; skip leaves the story unticked and its dependents undispatched; stop ends the run and leaves the epic branch as it is.

#### Scenario: Skip
- **WHEN** the human chooses to skip a failed story
- **THEN** its checkboxes stay unticked and the stories that depend on it are reported as blocked

#### Scenario: Split
- **WHEN** the human chooses to split a story
- **THEN** the conductor proposes the new groups, shows the `tasks.md` diff, and commits it to the epic branch after approval

### Requirement: Other reasons to stop and ask
The conductor SHALL stop the affected work and ask when: a worker reports `blocked`; a usage limit or session error interrupted work; a worktree or the repo is in an unexpected state; `bobbin.yaml` is missing steps or a command does not exist; a diff leaves the allowed paths; a full-run failure could not be fixed.

#### Scenario: Worker blocked
- **WHEN** a worker returns `RESULT: blocked` with a reason
- **THEN** the conductor shows the reason and asks how to proceed before retrying

#### Scenario: Usage limit
- **WHEN** the session reports a usage limit
- **THEN** the conductor reduces to one worker if it can continue, otherwise stops and tells the human that `/bobbin:run <change>` resumes the run

### Requirement: Plain, actionable questions
Each question SHALL state what happened, which story and stage, and the available options with their effect.

#### Scenario: Question content
- **WHEN** the conductor asks about a failed story
- **THEN** the message names the story, the last failed stage, the attempts used and each option
