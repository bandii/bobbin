## ADDED Requirements

### Requirement: Claude Code settings untouched
The installer SHALL NOT edit Claude Code settings files. It SHALL register the plugin only through `claude plugin marketplace add` and `claude plugin install`, with the user's consent, and leave permission rules and MCP servers to the user.

#### Scenario: Plugin installed
- **WHEN** the installer installs the Bobbin plugin
- **THEN** it runs only the two `claude plugin` commands and writes no `settings.json` itself
