# Spec Delta

## ADDED Requirements

### Requirement: Scan script
The plugin SHALL contain a scan script that `bobbin-scan` calls. It SHALL detect projects and propose components, run one proposed story step with a sample story ID, and validate config text without writing it. Each call SHALL print one result and exit. Only the sample run SHALL start other programs. The script itself SHALL write no file; files the started test command writes belong to that command.

#### Scenario: Detection changes nothing
- **WHEN** the scan script detects the projects of a repository
- **THEN** it prints one result with the proposed components and the open questions, and `git status` is the same as before

#### Scenario: Sample run result
- **WHEN** the scan script runs a story step that matches no test with a sample story ID
- **THEN** its result has the runner's exit code and the end of its output, and the script exits with success

#### Scenario: Proposal validated from stdin
- **WHEN** the scan script validates YAML text given on stdin that leaves a tracked file in no component
- **THEN** it prints the validator's error for that file, exits with a failure code, and `bobbin.yaml` is not created or changed
