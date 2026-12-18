## ADDED Requirements

### Requirement: MCP entries in worker instructions
The conductor SHALL list the entries of the top-level `mcp` list (see project-config) in every worker's instructions, or say that workers may use no MCP tools, so a worker does not try tools the guard will block.

#### Scenario: MCP entries passed
- **WHEN** `bobbin.yaml` sets `mcp: [context7, playwright]`
- **THEN** each worker's instructions name `context7` and `playwright` as the only MCP servers it may use

#### Scenario: No MCP
- **WHEN** `bobbin.yaml` has no `mcp` list
- **THEN** each worker's instructions say it may use no MCP tools
