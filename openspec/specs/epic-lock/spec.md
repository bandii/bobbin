# epic-lock Specification

## Purpose

Keeps the epic branch trustworthy when it turns red despite per-story verification: the conductor freezes merges and repairs the branch with fix stories before normal work continues. The lock exists only within the conductor's session.

## Requirements

### Requirement: Lock on red epic
When a full run fails after its flaky rerun, the conductor SHALL lock the epic for the rest of the session and tell the human the failing step. While locked, no regular story SHALL merge.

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
On locking, the conductor SHALL start a fix story with ID `<change>.fix-<n>`, run by a worker with the top-level `fixer` model, given the failing output. Fix stories SHALL exist only in the session, not in `tasks.md`, and SHALL be the only stories allowed to merge while locked. Their merge commit SHALL carry the `Story:` trailer like any other.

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
