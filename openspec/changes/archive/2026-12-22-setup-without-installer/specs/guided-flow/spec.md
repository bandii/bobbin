# Spec Delta

## MODIFIED Requirements

### Requirement: Calls what exists
`/bobbin:go` SHALL do its steps by calling OpenSpec's skills and Bobbin's commands, and SHALL NOT copy their logic. It SHALL find OpenSpec's propose and archive skills by the names the tested OpenSpec version installs, and SHALL stop with a clear message when one is missing.

#### Scenario: OpenSpec skill missing
- **WHEN** OpenSpec's propose skill is not installed
- **THEN** `/bobbin:go` names the missing skill and points to `/bobbin:setup`, which offers to install it
