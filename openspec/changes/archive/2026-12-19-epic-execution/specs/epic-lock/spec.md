## ADDED Requirements

### Requirement: Fix story scope
A fix story's allowed paths SHALL be every path owned by a component of `bobbin.yaml`, except `bobbin.yaml` itself and the change folder `openspec/changes/<change>/`. The merge queue SHALL check a fix story's diff against these paths like any other story.

#### Scenario: Fix touches two components
- **WHEN** fix story `add-upload.fix-1` changes `src/Core/Size.cs` and `src/Api/UploadController.cs`, both owned by components
- **THEN** the path check passes

#### Scenario: Fix edits the plan
- **WHEN** a fix story's diff changes `openspec/changes/add-upload/tasks.md` or `bobbin.yaml`
- **THEN** nothing is merged and the conductor asks the human

### Requirement: Fix story attempts
Every attempt of a fix story SHALL use the top-level `fixer` model. A fix story SHALL get `retries.worker` plus `retries.escalator` attempts in total, each from a fresh worktree on the current epic tip and given the latest failing output.

#### Scenario: Fixer retries
- **WHEN** `retries` is `{ worker: 2, escalator: 1 }` and the first two fix attempts fail
- **THEN** a third attempt starts with the `fixer` model, and after it fails the conductor asks the human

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
