## MODIFIED Requirements

### Requirement: Optional companions are named, not required
The installer SHALL list optional companions, such as other Claude Code plugins that Bobbin can use when present, as optional, and SHALL NOT fail or install them unless the user asks. The default companions SHALL be memsearch and Compound Engineering. For an absent companion the installer SHALL show the commands that install it.

#### Scenario: Optional plugin absent
- **WHEN** an optional plugin is not installed
- **THEN** it is shown as optional and absent, and the exit code is unaffected

#### Scenario: Compound Engineering absent
- **WHEN** the installer runs with `--yes` and Compound Engineering is not installed
- **THEN** the summary shows it as optional and absent with its two install commands, and the installer does not install it

#### Scenario: Compound Engineering present
- **WHEN** `compound-engineering@compound-engineering-plugin` is installed and enabled
- **THEN** the summary shows it as ready
