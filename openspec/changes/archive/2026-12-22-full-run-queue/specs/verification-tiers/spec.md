# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

