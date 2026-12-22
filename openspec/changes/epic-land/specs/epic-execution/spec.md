# Spec Delta

## ADDED Requirements

### Requirement: Landing in one call
The conductor SHALL run the merge queue steps of one story as one background call of the tier script: integrate, tier 2, merge and tier 3, in this order. The call SHALL stop at the first problem and return one result that names the stage. The conductor SHALL handle that stage as it handles the same problem from a single step. It SHALL use this call for stories, for fix stories and for a leftover story that the human chose to integrate.

#### Scenario: Story lands
- **WHEN** the worker of `add-upload.parser` returns `done`, and integrate, tier 2, merge and tier 3 all pass
- **THEN** the conductor made one call for these four steps, and it reads one result that shows the story merged and tier 3 passed

#### Scenario: Tier 2 fails inside the call
- **WHEN** tier 2 of `add-upload.parser` fails inside the call
- **THEN** nothing is merged, the result names the stage `component` with the failing step, and the story counts a failed attempt

#### Scenario: Path violation inside the call
- **WHEN** the diff of `add-upload.parser` holds a file outside its `Paths`
- **THEN** no test runs, nothing is merged, the result names the stage `paths` with the files, and the conductor asks the human

#### Scenario: Tier 3 fails inside the call
- **WHEN** the story merges and tier 3 then fails after its rerun
- **THEN** the result shows the story merged and names the stage `full` with the failing step, and the epic is locked as described in epic-lock

#### Scenario: Epic busy during the call
- **WHEN** the worker of `add-upload.api` fails while the landing call of `add-upload.parser` runs
- **THEN** the conductor runs no `discard` and starts no worker until the landing call has returned, and then handles the failed attempt

#### Scenario: Commit message rejected
- **WHEN** a `commit-msg` hook rejects the message inside the call
- **THEN** the result names the stage `commit`, the conductor rewrites the message and makes the call again, and no attempt is counted

### Requirement: Tier 3 left to the conductor
When a landing call has merged the story and could not finish tier 3, it SHALL say so in its result and exit with the waiting code. This SHALL happen when the full-run lock stays taken, and when too little time is left for tier 3. The conductor SHALL then start tier 3 on its own, keep the epic busy, and count no attempt.

#### Scenario: Lock taken by another change
- **WHEN** `add-upload.parser` merges inside the call while the full run of `add-search` holds the lock until the wait ends
- **THEN** the result shows the story merged and names `add-search` as the holder, the exit code is 3, and the conductor starts `tier.js full add-upload` in the background
