# epic-lock Specification

## Purpose

Keeps the epic branch trustworthy when it turns red despite per-story verification: the conductor freezes merges and repairs the branch with fix stories before normal work continues. The lock exists only within the conductor's session.

## Requirements

### Requirement: Lock on red epic
When a full run fails after its flaky rerun, the conductor SHALL lock the epic until the full steps pass again and tell the human the failing step. While locked, no regular story SHALL merge.

#### Scenario: Full run fails
- **WHEN** the full steps fail on the epic branch after the rerun
- **THEN** the epic is locked with the failing step as the reason

#### Scenario: Merge attempted while locked
- **WHEN** a story is ready to integrate while the lock is set
- **THEN** it waits in the queue and is not merged

### Requirement: Running work continues
While locked, workers already running SHALL continue, and their finished stories SHALL wait in the merge queue.

#### Scenario: Worker finishes during lock
- **WHEN** a worker finishes while the epic is locked
- **THEN** its story waits and is integrated after the unlock

### Requirement: Fix stories
On locking, the conductor SHALL start a fix story with ID `<change>.fix-<n>`, run by a worker with the fixer model of that attempt (see "Fix story attempts"), given the failing output. Fix stories SHALL exist only in the session, not in `tasks.md`, and SHALL be the only stories allowed to merge while locked. Their merge commit SHALL carry the `Story:` trailer like any other.

#### Scenario: Fix merges under lock
- **WHEN** a fix story passes tier 2
- **THEN** it merges even though the epic is locked, and the full steps run again

### Requirement: Unlock on green
The conductor SHALL lift the lock when the full steps pass again. Waiting stories SHALL then be rebased on the new tip and integrated normally.

#### Scenario: Recovered
- **WHEN** the full steps pass after the fix
- **THEN** the lock is lifted and waiting stories resume

### Requirement: Unfixable lock
If fix stories fail after their retries, the conductor SHALL stop and ask the human what to do, and SHALL keep the epic locked.

#### Scenario: Fix fails
- **WHEN** the fixer's attempts are used and the full steps are still red
- **THEN** the conductor reports the state and waits for a decision

### Requirement: Fix story scope
A fix story's allowed paths SHALL be every path owned by a component of `bobbin.yaml`, except `bobbin.yaml` itself and the change folder `openspec/changes/<change>/`. The merge queue SHALL check a fix story's diff against these paths like any other story.

#### Scenario: Fix touches two components
- **WHEN** fix story `add-upload.fix-1` changes `src/Core/Size.cs` and `src/Api/UploadController.cs`, both owned by components
- **THEN** the path check passes

#### Scenario: Fix edits the plan
- **WHEN** a fix story's diff changes `openspec/changes/add-upload/tasks.md` or `bobbin.yaml`
- **THEN** nothing is merged and the conductor asks the human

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

### Requirement: Fix story numbering
Fix story numbers SHALL start at 1 in each session and grow by one for each new fix story. On resume, a leftover fix-story worktree SHALL be reported and discarded, because the lock is found again by the first full run.

#### Scenario: Leftover fix worktree
- **WHEN** a session died while `.bobbin/worktrees/add-upload.fix-1` existed and the user runs `/bobbin:run add-upload` again
- **THEN** the conductor reports the worktree, discards it and its branch, and runs the full tier before anything else

### Requirement: Fix story start
On locking, the conductor SHALL start the fix story at once, without waiting for path overlap with running stories or for a free worker slot. At most one fix story SHALL run at a time.

#### Scenario: Fix starts while workers run
- **WHEN** the epic locks while three workers run and `max_workers` is 3
- **THEN** fix story `add-upload.fix-1` starts at once next to them, and no second fix story starts until it has merged or failed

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
