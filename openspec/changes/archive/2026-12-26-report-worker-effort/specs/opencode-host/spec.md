# Spec Delta

## ADDED Requirements

### Requirement: Context table in OpenCode reports
The OpenCode report SHALL show the context table and the view over all runs with the same rules, names and layout as the Claude Code report. It SHALL take calls, results and token counts from the session API. A failed `patch` call SHALL count for `edit` and for no file, because its input has no path field.

#### Scenario: Same sessions, same table
- **WHEN** a Claude Code run and an OpenCode run have the same calls, result texts and token counts
- **THEN** both reports show the same context table

#### Scenario: All runs in OpenCode
- **WHEN** a user runs `/bobbin:report --all` in OpenCode
- **THEN** the table covers every session of this repository that has a Bobbin worker as a child session

#### Scenario: Compacted session
- **WHEN** OpenCode returns only the messages since the last compaction of a session
- **THEN** the table counts those messages, and the report names the session as compacted
