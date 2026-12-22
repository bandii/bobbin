# Spec Delta

## MODIFIED Requirements

### Requirement: Review readiness
When every story is done and the last full run is green, the conductor SHALL tell the human the epic branch is ready for review and suggest opening a pull request into the main branch. When the run had friction, the conductor SHALL first park its lesson lines and ask about them, as the `lessons-learned` capability describes.

#### Scenario: Epic complete
- **WHEN** the last story is merged and the full tier passes
- **THEN** the conductor reports the branch and the story count and suggests `/bobbin:report <change>`

#### Scenario: Epic complete after friction
- **WHEN** the last story is merged, the full tier passes, and one story needed a second attempt
- **THEN** the conductor parks its lesson lines and asks about each one before it reports that the branch is ready for review

### Requirement: Headless runs
In a headless session the conductor SHALL stop at the first point it would otherwise ask the human, leave the epic branch and worktrees as they are, and exit with a summary. When the run had friction, the conductor SHALL park its lesson lines before it exits, and the summary SHALL list them.

#### Scenario: Failure in headless mode
- **WHEN** a story fails after all attempts in `claude -p`
- **THEN** the session ends with a summary naming the story, the stage and the reason

#### Scenario: Lessons in headless mode
- **WHEN** a headless run ends after a story failed once
- **THEN** the lesson lines are parked in `.bobbin/lessons/<change>.md`, and the summary lists them and says that the next interactive `/bobbin:run <change>` or `/bobbin:go <change>` asks about them

### Requirement: Epic cleanup
The epic script's `cleanup <change>` SHALL remove the epic worktree, the epic branch, the change's story worktrees and branches, the gate files of its stories, and the change's parked lessons file. It SHALL remove them only when the epic branch is absent or an ancestor of the current branch, no story worktree is left, and no task of the change is unticked. Otherwise it SHALL remove nothing and report the reasons, unless `--force` is given.

#### Scenario: Merged epic
- **WHEN** `bobbin/add-upload` is an ancestor of the current branch and no story worktree is left
- **THEN** `cleanup add-upload` removes `.bobbin/epics/add-upload`, `bobbin/add-upload` and the gate files of `add-upload` stories, and reports `epic: merged`

#### Scenario: Parked lessons removed
- **WHEN** `bobbin/add-upload` is merged and `.bobbin/lessons/add-upload.md` exists
- **THEN** `cleanup add-upload` removes the file and names it in what it removed, and `--dry-run` names it without removing it

#### Scenario: Unmerged or squash-merged epic
- **WHEN** `bobbin/add-upload` is not an ancestor of the current branch, for example after a squash merge
- **THEN** `cleanup add-upload` removes nothing, reports `epic: unmerged` with the files whose content differs in the current branch, and exits 1

#### Scenario: Leftover story worktree
- **WHEN** `.bobbin/worktrees/add-upload.parser` still exists
- **THEN** `cleanup add-upload` removes nothing, names the story, and exits 1

#### Scenario: Run in progress
- **WHEN** a run of `add-upload` just started, so `bobbin/add-upload` equals the current branch, and its tasks are unticked
- **THEN** `cleanup add-upload` removes nothing, reports the unticked tasks, and exits 1

#### Scenario: Forced cleanup
- **WHEN** `cleanup add-upload --force` runs with an unmerged epic and a leftover story worktree that has uncommitted files
- **THEN** it removes both worktrees and both branches

#### Scenario: Other changes untouched
- **WHEN** `cleanup add-upload` runs and change `add-export` has an epic worktree, gate files and a parked lessons file
- **THEN** nothing of `add-export` is removed
