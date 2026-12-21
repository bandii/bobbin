# Spec Delta

## ADDED Requirements

### Requirement: Epic cleanup
The epic script's `cleanup <change>` SHALL remove the epic worktree, the epic branch, the change's story worktrees and branches, and the gate files of its stories. It SHALL remove them only when the epic branch is absent or an ancestor of the current branch, no story worktree is left, and no task of the change is unticked. Otherwise it SHALL remove nothing and report the reasons, unless `--force` is given.

#### Scenario: Merged epic
- **WHEN** `bobbin/add-upload` is an ancestor of the current branch and no story worktree is left
- **THEN** `cleanup add-upload` removes `.bobbin/epics/add-upload`, `bobbin/add-upload` and the gate files of `add-upload` stories, and reports `epic: merged`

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
- **WHEN** `cleanup add-upload` runs and change `add-export` has an epic worktree and gate files
- **THEN** nothing of `add-export` is removed
