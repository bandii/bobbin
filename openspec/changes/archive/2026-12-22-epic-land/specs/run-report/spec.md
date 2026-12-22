# Spec Delta

## ADDED Requirements

### Requirement: Landing calls in the report
The report SHALL read a landing call like the checks inside it. Its tier 2 and tier 3 results SHALL count as story checks and full-suite checks, timed by the run time in each result. Their flaky reruns SHALL count for the story. A landing call that failed at tier 3 SHALL count as a red full run.

#### Scenario: One landing call
- **WHEN** a landing call of `add-upload.parser` ran tier 2 for 2 seconds and tier 3 for 80 seconds, and both passed
- **THEN** the Time section shows one story check of 2 seconds and one full-suite check of 80 seconds

#### Scenario: Flaky step inside a landing call
- **WHEN** the tier 2 `test` step of `add-upload.parser` passed only on its rerun inside a landing call
- **THEN** the story row shows one flaky rerun

#### Scenario: Landing call that fails at tier 2
- **WHEN** a landing call of `add-upload.parser` ends with stage `component`
- **THEN** the report counts no red full run for it

#### Scenario: Landing call time is check time
- **WHEN** a landing call ran for 90 seconds and no worker ran during it
- **THEN** the 90 seconds count as checks only in the time split
