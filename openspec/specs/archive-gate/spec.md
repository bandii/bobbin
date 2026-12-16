# archive-gate Specification

## Purpose

Prevents archiving an OpenSpec change before the Bobbin run that implements it is finished and merged, so that specs are not merged into the main specification while work is unfinished (`UserPromptSubmit` hook).

## Requirements

### Requirement: Block archive of unfinished runs
When a prompt starts an OpenSpec archive of change `<id>` whose `tasks.md` has Bobbin stories, the gate SHALL block the prompt if any story's checkboxes are unticked in the main checkout, if a story worktree for the change exists, or if branch `bobbin/<id>` exists and is not merged into the current branch.

#### Scenario: Unmerged epic branch
- **WHEN** the user archives a change whose epic branch has commits not in the current branch
- **THEN** the prompt is blocked and the message says to merge `bobbin/<id>` first

#### Scenario: Running story
- **WHEN** a worktree for one of the change's stories exists
- **THEN** the archive is blocked and the message names the story

#### Scenario: Unticked story
- **WHEN** a story's checkboxes are unticked in the main checkout
- **THEN** the archive is blocked and the message names the story

### Requirement: Allow finished or unmanaged changes
The gate SHALL allow the archive when every story is ticked, no story worktree exists and the epic branch is merged or gone, and when the change has no Bobbin stories at all.

#### Scenario: Finished run
- **WHEN** the epic branch was merged and all stories are ticked
- **THEN** the archive prompt passes unchanged

#### Scenario: Change not run by Bobbin
- **WHEN** the change's `tasks.md` has no `Story:` lines
- **THEN** the archive prompt passes unchanged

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
