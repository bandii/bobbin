# project-config Specification

## ADDED Requirements

### Requirement: Compaction switch
The config SHALL accept the top-level setting `compact`, `true` or `false`, with the default `true`. With `false`, Bobbin SHALL NOT ask the host for a compaction, and the pause line SHALL NOT say that it is safe to compact. The setting SHALL NOT change compactions that the user or the host starts. Any other value SHALL fail validation.

#### Scenario: Default
- **WHEN** `bobbin.yaml` does not contain `compact`
- **THEN** Bobbin compacts at the pause points

#### Scenario: Switched off
- **WHEN** `bobbin.yaml` contains `compact: false` and `/bobbin:go add-upload` reaches a pause point
- **THEN** the last line is only the command to continue with, and the session is not compacted

#### Scenario: Wrong value
- **WHEN** `bobbin.yaml` contains `compact: sometimes`
- **THEN** validation fails and names the setting and its allowed values
