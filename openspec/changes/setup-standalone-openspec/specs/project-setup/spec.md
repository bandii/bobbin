# Spec Delta

## ADDED Requirements

### Requirement: Older standalone OpenSpec CLI
When the installed `openspec` is older than the tested version and is the standalone CLI, setup SHALL name `openspec install <tested>` as the way to update it, for the user to run. Before the user chooses, setup SHALL warn that the npm command adds a second copy and that the order of `PATH` decides which one runs. Setup SHALL NOT install or update the standalone CLI.

#### Scenario: Standalone CLI is older
- **WHEN** the standalone CLI is older than the tested version
- **THEN** setup shows both versions, `openspec install <tested>` and the warning about a second copy, and then asks whether to install the tested version with npm, continue, or stop

#### Scenario: npm package is older
- **WHEN** the npm package is older than the tested version
- **THEN** setup shows both versions and the npm command, and gives no warning about a second copy

#### Scenario: Standalone CLI at the tested version
- **WHEN** the standalone CLI is installed at the tested version
- **THEN** setup uses it and asks nothing about it
