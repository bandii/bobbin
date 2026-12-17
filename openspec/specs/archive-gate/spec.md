# archive-gate Specification

## Purpose

Prevents archiving an OpenSpec change before the Bobbin run that implements it is finished and merged, so that specs are not merged into the main specification while work is unfinished (`UserPromptSubmit` hook).

## Requirements

### Requirement: Block archive of unfinished runs
When a prompt starts an OpenSpec archive of change `<id>` whose `tasks.md` has Bobbin stories, the gate SHALL block the prompt if any story's checkboxes are unticked in the main checkout, if a story worktree for the change exists, or if branch `bobbin/<id>` exists and is not merged into the current branch.

#### Scenario: Unmerged epic branch
- **WHEN** the user archives a change whose epic branch has commits not in the current branch
- **THEN** the prompt is blocked and the message says to merge `bobbin/<id>` first, or to delete the branch if it was merged by squash

#### Scenario: Running story
- **WHEN** a worktree for one of the change's stories exists
- **THEN** the archive is blocked and the message names the story

#### Scenario: Unticked story
- **WHEN** a story's checkboxes are unticked in the main checkout
- **THEN** the archive is blocked and the message names the story

### Requirement: Allow finished or unmanaged changes
The gate SHALL allow the archive when every story is ticked, no story worktree exists and the epic branch is merged or gone. It SHALL also allow it when the change was not run by Bobbin: its `tasks.md` has no `Story:` and no `Paths:` lines and branch `bobbin/<id>` does not exist.

#### Scenario: Finished run
- **WHEN** the epic branch was merged and all stories are ticked
- **THEN** the archive prompt passes unchanged

#### Scenario: Change not run by Bobbin
- **WHEN** the change's `tasks.md` has no `Story:` or `Paths:` lines and there is no branch `bobbin/<id>`
- **THEN** the archive prompt passes unchanged

#### Scenario: Single-story change
- **WHEN** a change's only group has a `Paths:` line but no `Story:` line, and its box is unticked
- **THEN** the archive is blocked and the message names the change as the story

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
When an archive prompt names no change, the gate SHALL check every active change. It SHALL allow the prompt when none of them is unfinished, and otherwise block it, list the unfinished changes and ask the user to name the change to archive.

#### Scenario: No name, one unfinished run
- **WHEN** the prompt is `/openspec-archive-change` alone and change `add-upload` has an unmerged epic branch
- **THEN** the prompt is blocked, `add-upload` is listed, and the message suggests `/openspec-archive-change <change>`

#### Scenario: No name, nothing unfinished
- **WHEN** the prompt names no change and no active change has an unfinished Bobbin run
- **THEN** the prompt passes unchanged

### Requirement: Declared entry-point limit
The gate SHALL be documented as covering only archive prompts the user types. An archive the model starts on its own, through the skill or `openspec archive`, is not checked.

#### Scenario: Documentation
- **WHEN** a user reads the plugin README
- **THEN** it states that only typed archive prompts are checked
