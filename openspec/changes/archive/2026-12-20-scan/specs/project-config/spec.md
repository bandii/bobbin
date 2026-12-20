# Spec Delta

## MODIFIED Requirements

### Requirement: One config file in the repo root
Bobbin SHALL read its configuration from `bobbin.yaml` in the repository root, as plain YAML, owned by the human. Agents SHALL NOT edit it; they propose changes in chat. The one exception is `bobbin-scan`, which SHALL write the file only after the human approves the proposal it showed.

#### Scenario: Config missing
- **WHEN** a Bobbin command needs the configuration and `bobbin.yaml` does not exist
- **THEN** the command stops and tells the user to run `/bobbin:setup`

#### Scenario: Config invalid YAML
- **WHEN** `bobbin.yaml` cannot be parsed
- **THEN** the command stops and reports the line and the parse problem

#### Scenario: Planning step proposes, does not edit
- **WHEN** the planning step finds a story path that no component owns
- **THEN** it proposes a component in chat and `bobbin.yaml` is unchanged

#### Scenario: Scan writes after approval
- **WHEN** the human approves the proposal that `bobbin-scan` showed
- **THEN** `bobbin-scan` writes `bobbin.yaml` with the approved content and nothing more
