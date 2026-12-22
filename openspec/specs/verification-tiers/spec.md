# verification-tiers Specification

## Purpose

Defines the three verification tiers Bobbin runs, where each runs, who triggers it, and how failures are counted, so that work is checked cheaply while it iterates and thoroughly before and after it joins the epic branch.

## Requirements

### Requirement: Tier 1 story verification
Tier 1 SHALL run the `story` steps of the components that own a file the story changed, in the story worktree, with the placeholders filled in (see project-config). Components that only depend on a changed component SHALL NOT be part of tier 1; tier 2 and tier 3 cover them. Tier 1 SHALL be run by the worker and enforced by the verify gate.

#### Scenario: Narrow iteration
- **WHEN** a worker runs the story steps
- **THEN** only tests carrying the change tag are selected, not the whole suite

#### Scenario: Dependent component left to later tiers
- **WHEN** a story changes only files of `core` and `api` depends on `core`
- **THEN** tier 1 runs the story steps of `core` only

### Requirement: Tier 2 component verification before merge
Tier 2 SHALL run, in the story worktree rebased on the current epic tip, the `component` steps of every component that owns a file the story changed and every component that directly depends on one of them, in config order. The changed files SHALL be the story's committed changes against the epic tip, including deleted files and both paths of a rename. A failure SHALL count as a failed attempt of that story.

#### Scenario: Dependent breakage
- **WHEN** a story changes `core` and breaks a test in `api`
- **THEN** tier 2 fails the story and nothing is merged

#### Scenario: Indirect dependent left to tier 3
- **WHEN** `web` depends on `api`, `api` depends on `core`, and a story changes only files of `core`
- **THEN** tier 2 runs the component steps of `core` and `api`, and not of `web`

#### Scenario: Moved file
- **WHEN** a story moves a file from a path owned by `core` to a path owned by `api`
- **THEN** tier 2 runs the component steps of both `core` and `api`

#### Scenario: Story not rebased
- **WHEN** tier 2 is asked to run for a story whose branch does not contain the current epic tip
- **THEN** it runs no step and reports that the story must be rebased first

#### Scenario: Nothing to run
- **WHEN** a story changes only files of components that have no `component` steps
- **THEN** tier 2 passes and reports that no step ran

### Requirement: Tier 3 full verification on the epic branch
Tier 3 SHALL run the config's `full` steps, the integration, UI and end-to-end tests that cross components, in the epic worktree after every merge into the epic branch and once when a run resumes.

#### Scenario: Full run after a merge
- **WHEN** a story merges into the epic branch
- **THEN** the conductor runs the full steps in the epic worktree before it merges anything else

#### Scenario: Final full run
- **WHEN** the last story merges
- **THEN** the full steps run before the epic is reported ready

### Requirement: Long-running steps
The conductor SHALL run steps that can exceed a foreground command's time limit in the background and wait for the result, and SHALL apply each step's `timeout_minutes`. A tier 2 or tier 3 run SHALL also stop itself, and report which step it cut off, before the shell tool's background time limit, so that it always ends with a result and leaves no process running.

#### Scenario: Long suite
- **WHEN** a full step has `timeout_minutes: 30`
- **THEN** it is not cut off by the shell tool's default time limit and is stopped only at its own timeout

#### Scenario: Run longer than the background limit
- **WHEN** the full steps together would run longer than the shell tool's background time limit
- **THEN** the run stops the step that reaches its overall limit, together with its child processes, and reports the run as failed with that step marked as cut off

### Requirement: Flaky step rerun
A failed tier 2 or tier 3 step SHALL be rerun once before the failure is counted, and the conductor SHALL tell the human when a rerun passed. A step that could not be started, such as a missing program, SHALL NOT be rerun.

#### Scenario: Flaky pass
- **WHEN** a step fails and passes on rerun
- **THEN** the step counts as passed and the conductor reports the flaky step

#### Scenario: Consistent failure
- **WHEN** a step fails twice
- **THEN** the failure is counted

#### Scenario: Missing program
- **WHEN** a step's program does not exist
- **THEN** the step fails once with "command not found" and is not rerun

### Requirement: Epic busy during a full run
While a full run is in progress or waits for the lock, the conductor SHALL merge no story and SHALL start no new worker. Workers already running SHALL continue, and stories that finish SHALL wait in the merge queue. When the full run passes, merging and dispatch SHALL resume; when it fails, the epic lock applies.

#### Scenario: Story finishes during a full run
- **WHEN** a worker finishes while the full steps run on the epic branch
- **THEN** its story waits in the merge queue and is integrated after the full run passes

#### Scenario: Ready story during a full run
- **WHEN** a story becomes ready to dispatch while the full steps run
- **THEN** no worker starts for it until the full run has passed

#### Scenario: Full run fails
- **WHEN** the full steps fail after their rerun
- **THEN** the epic is locked as described in epic-lock, and waiting stories stay queued

#### Scenario: Story finishes while the full run waits
- **WHEN** a worker finishes while the full run of its epic waits for the lock
- **THEN** its story waits in the merge queue until that full run has passed

### Requirement: Tier result
A tier 2 or tier 3 run SHALL end with one machine-readable result for the conductor that gives the tier, the selected components, each step run with its outcome and number of attempts, the failing step with the tail of its output, the steps that passed only on rerun, and whether the run was cut off. A run that cannot start, such as with an invalid `bobbin.yaml` or a missing worktree, SHALL report that as an error, distinct from a failing step.

#### Scenario: Failed step reported
- **WHEN** the `test` step of `api` fails twice in tier 2
- **THEN** the result marks the run as failed and names `api`, `test`, its exit code and its output tail

#### Scenario: Run cannot start
- **WHEN** tier 3 is asked to run and the epic worktree does not exist
- **THEN** the result is an error that names the missing worktree, and no step runs

### Requirement: Configuration read from the main checkout
Tiers 2 and 3 SHALL read `bobbin.yaml` from the main checkout, not from the story or epic worktree, so that a story cannot change the checks it is held to.

#### Scenario: Story edits bobbin.yaml
- **WHEN** a story's commits remove the `component` steps of `core` from the worktree's `bobbin.yaml`
- **THEN** tier 2 still runs the `component` steps of `core` as configured in the main checkout

### Requirement: One full run per clone
A tier 3 run SHALL take a lock in the `.bobbin/` folder of the main checkout before it runs a step, and SHALL release it when it ends. Taking the lock SHALL be atomic, so that only one tier 3 run per clone runs steps at a time. Tier 2 runs and the verify gate SHALL NOT take the lock.

#### Scenario: Two epics merge at the same time
- **WHEN** the epics `add-upload` and `add-search` of one clone both start a tier 3 run
- **THEN** only one of them runs its full steps, and the other waits for the lock

#### Scenario: Lock released after a failure
- **WHEN** a tier 3 run holds the lock and a full step fails after its rerun
- **THEN** the run releases the lock before it reports the failure

#### Scenario: Tier 2 during a full run
- **WHEN** a tier 3 run of `add-upload` holds the lock and a tier 2 run of `add-search` starts
- **THEN** the tier 2 run does not wait for the lock

#### Scenario: Run that cannot start
- **WHEN** a tier 3 run reports an error because the epic worktree is missing
- **THEN** it has not taken the lock, or has released it

### Requirement: Takeover of a dead lock
A tier 3 run SHALL take over a lock whose holder process no longer runs, or whose holder's time limit is past. When two runs find the same dead lock, only one of them SHALL take it.

#### Scenario: Holder process killed
- **WHEN** the lock names a process that no longer runs, for example after the session was closed during a full run
- **THEN** the next tier 3 run takes over the lock and runs its steps without waiting

#### Scenario: Holder past its time limit
- **WHEN** the lock names a process that runs, but the holder's time limit plus a margin is past
- **THEN** the next tier 3 run takes over the lock

#### Scenario: Two runs find a dead lock
- **WHEN** two tier 3 runs find the same dead lock at the same moment
- **THEN** one of them takes the lock and the other waits for it

### Requirement: Waiting for the lock
While another live run holds the lock, a tier 3 run SHALL wait for a few minutes at most. When the lock is still taken, it SHALL end with a waiting result. The conductor SHALL then start the tier 3 run again.

#### Scenario: Lock free within the wait
- **WHEN** the full run of `add-search` releases the lock while the full run of `add-upload` waits
- **THEN** the full run of `add-upload` takes the lock and runs its steps

#### Scenario: Lock still taken
- **WHEN** the full run of `add-search` still holds the lock at the end of the wait
- **THEN** the full run of `add-upload` ends with a waiting result that names `add-search`, and the conductor starts it again

#### Scenario: Waiting is not a failure
- **WHEN** a tier 3 run ends with a waiting result
- **THEN** the conductor counts no failed attempt, does not lock the epic, starts no fix story and does not ask the human

### Requirement: Full-run time limit starts at the lock
The time limit of a tier 3 run SHALL start when it takes the lock. The wait for the lock plus this time limit SHALL fit within the shell tool's background time limit.

#### Scenario: Wait does not shorten the run
- **WHEN** a tier 3 run waits 4 minutes for the lock and then takes it
- **THEN** its steps get the same time limit as a run that took the lock at once

### Requirement: Waiting result
A tier 3 run that ends while waiting for the lock SHALL report that as waiting, distinct from a failing step and from an error. The result SHALL name the holder's change and run no step, and the exit code SHALL be 3.

#### Scenario: Run waits
- **WHEN** tier 3 ends because the lock is still taken
- **THEN** the result is marked as waiting, names the holder's change, has no error and no failed step, and the exit code is 3

### Requirement: Time limit of a landing call
A landing call SHALL keep one time limit for all its steps, so that it ends before the shell tool's background time limit. It SHALL start tier 3 only when the time left covers the wait for the lock plus the sum of the `timeout_minutes` of the `full` steps. Otherwise it SHALL end after the merge and leave tier 3 to the conductor.

#### Scenario: Enough time left
- **WHEN** tier 2 took 3 minutes and the only `full` step has `timeout_minutes: 15`
- **THEN** the landing call runs tier 3 itself

#### Scenario: Too little time left
- **WHEN** tier 2 took 100 minutes of a 110-minute limit and the only `full` step has `timeout_minutes: 15`
- **THEN** the call merges the story, runs no `full` step, reports that tier 3 is left to the conductor, and exits with code 3

#### Scenario: Tier 3 is not cut off by the landing call
- **WHEN** a landing call runs tier 3
- **THEN** each `full` step gets its own `timeout_minutes`, and a cut-off step in the result is never caused by time that tier 2 used

### Requirement: Run time in a tier result
A tier 2 or tier 3 result SHALL hold the time its steps ran, in milliseconds. The time SHALL leave out the wait for the full-run lock.

#### Scenario: Time recorded
- **WHEN** a tier 2 run with one step takes 4 seconds
- **THEN** its result holds a run time of about 4000 milliseconds
