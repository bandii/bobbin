## MODIFIED Requirements

### Requirement: Tier 1 story verification
Tier 1 SHALL run the `story` steps of the components that own a file the story changed, in the story worktree, with the story ID substituted. Components that only depend on a changed component SHALL NOT be part of tier 1; tier 2 and tier 3 cover them. Tier 1 SHALL be run by the worker and enforced by the verify gate.

#### Scenario: Narrow iteration
- **WHEN** a worker runs the story steps
- **THEN** only tests carrying the story ID are selected, not the whole suite

#### Scenario: Dependent component left to later tiers
- **WHEN** a story changes only files of `core` and `api` depends on `core`
- **THEN** tier 1 runs the story steps of `core` only

### Requirement: Tier 3 full verification on the epic branch
Tier 3 SHALL run the config's `full` steps, the integration, UI and end-to-end tests that cross components, in the epic worktree after every merge into the epic branch and once when a run resumes.

#### Scenario: Periodic full run
- **WHEN** a story merges into the epic branch
- **THEN** the conductor runs the full steps in the epic worktree before it merges anything else

#### Scenario: Final full run
- **WHEN** the last story merges
- **THEN** the full steps run before the epic is reported ready

## ADDED Requirements

### Requirement: Epic busy during a full run
While a full run is in progress, the conductor SHALL merge no story and SHALL start no new worker. Workers already running SHALL continue, and stories that finish SHALL wait in the merge queue. When the full run passes, merging and dispatch SHALL resume; when it fails, the epic lock applies.

#### Scenario: Story finishes during a full run
- **WHEN** a worker finishes while the full steps run on the epic branch
- **THEN** its story waits in the merge queue and is integrated after the full run passes

#### Scenario: Ready story during a full run
- **WHEN** a story becomes ready to dispatch while the full steps run
- **THEN** no worker starts for it until the full run has passed

#### Scenario: Full run fails
- **WHEN** the full steps fail after their rerun
- **THEN** the epic is locked as described in epic-lock, and waiting stories stay queued
