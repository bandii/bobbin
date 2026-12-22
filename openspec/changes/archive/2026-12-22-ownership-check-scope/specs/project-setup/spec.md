# Spec Delta

## MODIFIED Requirements

### Requirement: Configuration through the scan
Setup SHALL run `bobbin-scan` to propose `bobbin.yaml` and SHALL validate the result with the config validator. Setup SHALL show the validator's warnings, including tracked files that belong to no component.

#### Scenario: No config yet
- **WHEN** `bobbin.yaml` does not exist
- **THEN** setup runs the scan, the user reviews the proposal, and the written file passes validation

#### Scenario: Unowned file in a valid config
- **WHEN** `bobbin.yaml` is valid and the tracked file `assets/logo.png` belongs to no component
- **THEN** setup shows a warning that names `assets/logo.png` and says that stories cannot change it
