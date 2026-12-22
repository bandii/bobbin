## ADDED Requirements

### Requirement: Newer OpenSpec is kept
When the installed `openspec` is newer than the tested version, the installer SHALL report it as newer with both versions and SHALL NOT replace it, also with `--yes`. The summary SHALL list it as not as tested, with the command that installs the tested version. A newer `openspec` SHALL NOT make the exit code non-zero. When the installed `openspec` is older than the tested version, the installer SHALL offer the tested version as for a missing item.

#### Scenario: Newer OpenSpec with --yes
- **WHEN** `openspec` 2.5.0 is installed, 2.4.1 is tested, and the installer runs with `--yes`
- **THEN** it runs no npm command, shows the item as newer with both versions, and exits with code 0

#### Scenario: Newer OpenSpec without --yes
- **WHEN** `openspec` is newer than tested and the installer runs without options
- **THEN** it does not ask to install OpenSpec, and the summary shows the command that installs the tested version

#### Scenario: Older OpenSpec with --yes
- **WHEN** `openspec` 2.3.0 is installed, 2.4.1 is tested, and the installer runs with `--yes`
- **THEN** it runs `npm install -g @fission-ai/openspec@2.4.1` and checks the version again
