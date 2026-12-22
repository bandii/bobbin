# archive-gate Specification

## Purpose

Prevents archiving an OpenSpec change before the Bobbin run that implements it is finished and merged, so that specs are not merged into the main specification while work is unfinished (`UserPromptSubmit` hook).

## Requirements

### Requirement: Block archive of unfinished runs
Every change SHALL be treated as a Bobbin change. When a prompt starts an OpenSpec archive of change `<id>`, the gate SHALL block it if the change has no `tasks.md`, if its `tasks.md` does not have valid Bobbin stories, if any story's checkboxes are unticked, if a worktree of one of its stories or fix stories exists, or if branch `bobbin/<id>` exists and is not merged into the current branch. Checkboxes SHALL be read in the checkout where the prompt runs.

#### Scenario: Unmerged epic branch
- **WHEN** the user archives a change whose epic branch has commits not in the current branch
- **THEN** the prompt is blocked and the message says to merge `bobbin/<id>` first, or, if it was merged by squash, to remove the epic worktree `.bobbin/epics/<id>` and delete the branch

#### Scenario: Running story
- **WHEN** a worktree for one of the change's stories exists
- **THEN** the archive is blocked and the message names the story

#### Scenario: Unticked story
- **WHEN** a story's checkboxes are unticked in the checkout where the prompt runs
- **THEN** the archive is blocked and the message names the story

#### Scenario: Single-story change
- **WHEN** a change's only group has a `Paths:` line but no `Story:` line, and its box is unticked
- **THEN** the archive is blocked and the message names the change as the story

#### Scenario: No tasks.md
- **WHEN** the change folder has no `tasks.md`
- **THEN** the archive is blocked and the message says the change is not planned yet and suggests `/bobbin:go <id>`

#### Scenario: No Bobbin stories
- **WHEN** the change's `tasks.md` has groups without `Paths:` lines
- **THEN** the archive is blocked, the story problems are listed, and the message suggests `/bobbin:go <id>`

#### Scenario: Leftover fix story
- **WHEN** a worktree `.bobbin/worktrees/<id>.fix-1` exists
- **THEN** the archive is blocked and the message names `<id>.fix-1`

### Requirement: Recognize the archive entry points
The gate SHALL recognize the archive skill and command names installed by the tested OpenSpec version, including `/openspec-archive-change` and `/opsx:archive`, and the change name that follows.

#### Scenario: Skill name
- **WHEN** the prompt is `/openspec-archive-change add-upload`
- **THEN** the gate evaluates the change `add-upload`

### Requirement: Errors block
If git or the change files cannot be read, the gate SHALL block the archive with the error and SHALL NOT silently allow it.

#### Scenario: Git error
- **WHEN** `git` fails while the gate checks the epic branch
- **THEN** the prompt is blocked and the error is shown

### Requirement: Archive prompt without a change name
When an archive prompt names no change, the gate SHALL allow it if there is no active change, check the change if there is exactly one, and otherwise block it, list the active changes and ask the user to name the change to archive with the same command the user typed.

#### Scenario: No name, one unfinished run
- **WHEN** the prompt is `/openspec-archive-change` alone and `add-upload`, the only active change, has an unmerged epic branch
- **THEN** the prompt is blocked with the same problems as for `/openspec-archive-change add-upload`

#### Scenario: No name, nothing unfinished
- **WHEN** the prompt names no change and the only active change is finished
- **THEN** the prompt passes unchanged

#### Scenario: No name, several active changes
- **WHEN** the prompt is `/opsx:archive` alone and two changes are active
- **THEN** the prompt is blocked, both changes are listed, and the message suggests `/opsx:archive <change>`

#### Scenario: No name, no active change
- **WHEN** the prompt names no change and `openspec/changes/` has no active change
- **THEN** the prompt passes unchanged

### Requirement: Declared entry-point limit
The gate SHALL be documented as covering only archive prompts the user types. An archive the model starts on its own, through the skill or `openspec archive`, is not checked.

#### Scenario: Documentation
- **WHEN** a user reads the section on limits in `docs/design.md`, which the README links
- **THEN** it states that only typed archive prompts are checked

### Requirement: Allow finished changes
The gate SHALL allow the archive only when the change's `tasks.md` has valid Bobbin stories, every story is ticked, no worktree of the change's stories or fix stories exists, and branch `bobbin/<id>` is merged into the current branch or does not exist.

#### Scenario: Finished run
- **WHEN** the epic branch was merged and all stories are ticked
- **THEN** the archive prompt passes unchanged

#### Scenario: Finished without an epic branch
- **WHEN** all stories are ticked and branch `bobbin/<id>` does not exist
- **THEN** the archive prompt passes unchanged
