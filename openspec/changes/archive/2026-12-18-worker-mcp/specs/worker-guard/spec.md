## MODIFIED Requirements

### Requirement: Applies to workers only
The guard SHALL act on `Bash` tool calls and on MCP tool calls (`mcp__<server>__<tool>`) only when the hook input identifies the Bobbin worker through `agent_type`. Calls from the main session SHALL always be allowed.

#### Scenario: Conductor commits
- **WHEN** the main session runs `git commit`
- **THEN** the guard allows it

#### Scenario: Conductor uses any MCP server
- **WHEN** the main session calls `mcp__slack__send_message`
- **THEN** the guard allows it, whatever `bobbin.yaml` lists

### Requirement: Declared limits
The guard SHALL be documented as a guard and not a security boundary: it matches the command text of `Bash` calls and cannot stop a worker that runs git through another program, a script, another shell tool such as `PowerShell`, or a disguised command, and it limits which MCP tools a worker calls, not what an allowed tool does. The documentation SHALL say these gaps are accepted because workers need a shell and file tools to do their work.

#### Scenario: Documentation
- **WHEN** a user reads the plugin README
- **THEN** it lists these gaps, says why they are accepted, and says the boundary is the user's own account and the conductor's diff check

## ADDED Requirements

### Requirement: MCP calls limited to the allow-list
The guard SHALL allow a worker's MCP call only when it matches an entry of the top-level `mcp` list in the main checkout's `bobbin.yaml` (see project-config). Every other MCP call from a worker SHALL be blocked with a reason that names the tool, lists the allowed entries, and tells the worker to finish with `RESULT: blocked` if it needs the tool.

#### Scenario: Allowed server
- **WHEN** the list is `[context7]` and a worker calls `mcp__context7__query-docs`
- **THEN** the call is allowed

#### Scenario: Server not listed
- **WHEN** the list is `[context7]` and a worker calls `mcp__slack__send_message`
- **THEN** the call is blocked and the reason lists `context7`

#### Scenario: Other tool of a listed server
- **WHEN** the only entry is `github/get_file_contents` and a worker calls `mcp__github__create_pull_request`
- **THEN** the call is blocked

### Requirement: MCP check fails closed
When the MCP check itself fails, for example because `bobbin.yaml` cannot be read or is invalid, the guard SHALL block the worker's MCP call and show the error. The git check keeps failing open.

#### Scenario: Invalid config
- **WHEN** `bobbin.yaml` in the main checkout does not parse and a worker calls any MCP tool
- **THEN** the call is blocked and the reason shows the parse error

#### Scenario: Git check error
- **WHEN** the git check throws on an unusual command
- **THEN** that `Bash` call is allowed, as before
