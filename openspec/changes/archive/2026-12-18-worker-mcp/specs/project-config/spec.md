## ADDED Requirements

### Requirement: MCP allow-list
The config SHALL accept an optional top-level `mcp` list. Each entry SHALL be a server name, which allows every tool of that server, or `<server>/<tool>`, which allows one tool. The server name SHALL be written as it appears in Claude Code's tool names `mcp__<server>__<tool>`. The list SHALL apply to every worker. Without it, workers SHALL get no MCP tools.

#### Scenario: Server entry
- **WHEN** `bobbin.yaml` sets `mcp: [context7]`
- **THEN** every worker may call any `mcp__context7__*` tool

#### Scenario: Tool entry
- **WHEN** `bobbin.yaml` sets `mcp: [github/get_file_contents]`
- **THEN** a worker may call `mcp__github__get_file_contents` and no other `mcp__github__*` tool

#### Scenario: No mcp setting
- **WHEN** `bobbin.yaml` has no `mcp` list
- **THEN** every MCP call from a worker is blocked

#### Scenario: Per-component list
- **WHEN** a component sets `mcp`
- **THEN** validation warns that `mcp` is a top-level setting and the component's list is ignored

### Requirement: MCP entries are validated
Validation SHALL fail for an `mcp` value that is not a list of non-empty text entries, and for an entry with more than one `/`, an empty server or tool part, or characters outside letters, digits, `-`, `_` and `.`. An entry written as a full tool name (`mcp__...`) SHALL fail with a message giving the short form.

#### Scenario: Full tool name
- **WHEN** `bobbin.yaml` sets `mcp: [mcp__github__get_issue]`
- **THEN** validation fails and suggests `github/get_issue`

#### Scenario: Not a list
- **WHEN** `bobbin.yaml` sets `mcp: playwright`
- **THEN** validation fails and shows the list form
