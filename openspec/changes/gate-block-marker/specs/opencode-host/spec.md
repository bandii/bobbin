# Spec Delta

## ADDED Requirements

### Requirement: Gate blocks are marked and counted in OpenCode
On OpenCode, the block marker SHALL use the ID of the worker session as the agent ID. A block caused by an error of the gate itself SHALL carry the marker when it counts toward the budget. The OpenCode report SHALL count failed verifications from these markers with the same rules as the Claude Code report.

#### Scenario: Failed step in OpenCode
- **WHEN** the gate blocks an OpenCode worker once and the worker then passes
- **THEN** the report shows one failed verification for its story

#### Scenario: Error of the gate
- **WHEN** the gate fails with an unexpected error and resumes the worker
- **THEN** the message to the worker holds the error and the marker, and the report counts the block
