# Spec Delta

## ADDED Requirements

### Requirement: Component fixer goes first
The first attempt of a fix story SHALL use the component fixer, when there is one. The component fixer SHALL come from the components that the `Paths` of the last merged story fall in and that set `models.fixer`. When several of them set one, the strongest SHALL be used. When there is no such story or no such component, every attempt SHALL use the top-level fixer.

#### Scenario: Component with a fixer
- **WHEN** story `add-upload.parser` lies in `core`, `core` sets `fixer: sonnet`, the top-level fixer is `opus`, and the full run fails after its merge
- **THEN** the first attempt of `add-upload.fix-1` uses `sonnet`, and the later attempts use `opus`

#### Scenario: Component without a fixer
- **WHEN** the last merged story lies only in `web`, and `web` sets no fixer
- **THEN** every attempt of the fix story uses the top-level fixer

#### Scenario: Story in several components
- **WHEN** the last merged story lies in `api` (fixer `haiku`), `core` (fixer `sonnet`) and `web` (no fixer)
- **THEN** the first attempt uses `sonnet`

### Requirement: Last merged story
The last merged story SHALL be the newest story of the change on the epic branch, not counting fix stories. The epic script SHALL find it from the `Story:` trailers, so a resumed run gets the same answer.

#### Scenario: Fix story merged last
- **WHEN** `add-upload.fix-1` merged after `add-upload.parser`, and the full run fails again
- **THEN** the component fixer still comes from the components of `add-upload.parser`

#### Scenario: No merged story
- **WHEN** a resumed run finds a red epic branch on which no story of the change has merged
- **THEN** every attempt of the fix story uses the top-level fixer

## MODIFIED Requirements

### Requirement: Fix stories
On locking, the conductor SHALL start a fix story with ID `<change>.fix-<n>`, run by a worker with the fixer model of that attempt (see "Fix story attempts"), given the failing output. Fix stories SHALL exist only in the session, not in `tasks.md`, and SHALL be the only stories allowed to merge while locked. Their merge commit SHALL carry the `Story:` trailer like any other.

#### Scenario: Fix merges under lock
- **WHEN** a fix story passes tier 2
- **THEN** it merges even though the epic is locked, and the full steps run again

### Requirement: Fix story attempts
A fix story SHALL get one attempt with the component fixer when there is one (see "Component fixer goes first"). It SHALL then get `retries.worker` plus `retries.escalator` attempts with the top-level `fixer` model. Each attempt SHALL start from a fresh worktree on the current epic tip and SHALL be given the latest failing output and the notes of the earlier attempts.

#### Scenario: Fixer retries
- **WHEN** `retries` is `{ worker: 2, escalator: 1 }`, there is no component fixer, and the first two fix attempts fail
- **THEN** a third attempt starts with the top-level `fixer` model, and after it fails the conductor asks the human

#### Scenario: Component fixer fails
- **WHEN** `retries` is `{ worker: 2, escalator: 1 }` and the attempt with the component fixer fails
- **THEN** up to three attempts with the top-level fixer follow, and the conductor asks the human only after the last one fails

#### Scenario: Same model on both levels
- **WHEN** the component fixer and the top-level fixer are both `opus`
- **THEN** the attempts run as for two different models, because validation has already warned about it
