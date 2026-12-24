# Spec Delta

## ADDED Requirements

### Requirement: Planning asks for no wording tests
The planning step SHALL NOT keep or write a task that asks for a test of the wording of a prose file. Such a task SHALL state another verification: a command, a link check or a manual check.

#### Scenario: Task asks for a phrase test
- **WHEN** a task says "add a test that the guide mentions the retry limit"
- **THEN** the rewritten task asks to document the retry limit and names a verification that is not a wording test
