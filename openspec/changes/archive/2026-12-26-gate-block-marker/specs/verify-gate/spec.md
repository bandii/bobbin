# Spec Delta

## ADDED Requirements

### Requirement: Block marker
Every block that the gate counts toward the failed-verification budget SHALL carry one marker line with the `agent_id` of the worker and the number of the failure. The gate SHALL write the marker itself and SHALL NOT ask the worker to repeat it. The marker SHALL contain no quote and no backslash, so that it stays the same inside escaped text.

#### Scenario: Failed step
- **WHEN** a story step of worker `a279` fails for the first time
- **THEN** the reason holds one marker line with agent `a279` and failure 1, and still names the step and its output tail

#### Scenario: Budget used up
- **WHEN** the third failure of worker `a279` uses up a budget of 3
- **THEN** the instruction to finish with `RESULT: failed` also holds the marker, with failure 3

#### Scenario: Allowed finish
- **WHEN** the gate allows a worker to finish
- **THEN** the gate writes no marker
