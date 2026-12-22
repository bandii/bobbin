# Spec Delta

## ADDED Requirements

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
