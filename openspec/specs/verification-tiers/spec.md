# verification-tiers Specification

## Purpose

Defines the three verification tiers Bobbin runs, where each runs, who triggers it, and how failures are counted, so that work is checked cheaply while it iterates and thoroughly before and after it joins the epic branch.

## Requirements

### Requirement: Tier 1 story verification
Tier 1 SHALL run the `story` steps of the components that own a file the story changed, in the story worktree, with the story ID substituted. Components that only depend on a changed component SHALL NOT be part of tier 1; tier 2 and tier 3 cover them. Tier 1 SHALL be run by the worker and enforced by the verify gate.

#### Scenario: Narrow iteration
- **WHEN** a worker runs the story steps
- **THEN** only tests carrying the story ID are selected, not the whole suite

#### Scenario: Dependent component left to later tiers
- **WHEN** a story changes only files of `core` and `api` depends on `core`
- **THEN** tier 1 runs the story steps of `core` only

### Requirement: Tier 2 component verification before merge
Tier 2 SHALL run, in the story worktree rebased on the current epic tip, the `component` steps of every component the story changed and every component that depends on one of them. A failure SHALL count as a failed attempt of that story.

#### Scenario: Dependent breakage
- **WHEN** a story changes `core` and breaks a test in `api`
- **THEN** tier 2 fails the story and nothing is merged

### Requirement: Tier 3 full verification on the epic branch
Tier 3 SHALL run the config's `full` steps, the integration, UI and end-to-end tests that cross components, in the epic worktree after every merge into the epic branch and once when a run resumes.

#### Scenario: Periodic full run
- **WHEN** a story merges into the epic branch
- **THEN** the conductor runs the full steps in the epic worktree before it merges anything else

#### Scenario: Final full run
- **WHEN** the last story merges
- **THEN** the full steps run before the epic is reported ready

### Requirement: Long-running steps
The conductor SHALL run steps that can exceed a foreground command's time limit in the background and wait for the result, and SHALL apply each step's `timeout_minutes`.

#### Scenario: Long suite
- **WHEN** a full step has `timeout_minutes: 30`
- **THEN** it is not cut off by the shell tool's default time limit and is stopped only at its own timeout

### Requirement: Flaky step rerun
A failed tier 2 or tier 3 step SHALL be rerun once before the failure is counted, and the conductor SHALL tell the human when a rerun passed.

#### Scenario: Flaky pass
- **WHEN** a step fails and passes on rerun
- **THEN** the step counts as passed and the conductor reports the flaky step

#### Scenario: Consistent failure
- **WHEN** a step fails twice
- **THEN** the failure is counted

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
