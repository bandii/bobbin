# Spec Delta

## ADDED Requirements

### Requirement: Failed verifications come from the block markers
The report SHALL count the failed verifications of a worker from the verify gate's block markers in that worker's transcript, wherever the host stores them. It SHALL count only markers with the agent ID of that worker, and each failure number once. It SHALL NOT depend on text that the host adds around the gate's message.

#### Scenario: Block inside a tool result
- **WHEN** Claude Code stores the gate's message as escaped text inside a tool result
- **THEN** the report counts the block

#### Scenario: Last block counts
- **WHEN** a worker is blocked three times and the third block uses up its budget
- **THEN** the report shows three failed verifications

#### Scenario: Block stored twice
- **WHEN** a transcript holds the same marker in two entries
- **THEN** the report counts one failed verification

#### Scenario: Marker of another worker
- **WHEN** a worker reads a file or output that holds a marker with another agent ID
- **THEN** the report does not count it
