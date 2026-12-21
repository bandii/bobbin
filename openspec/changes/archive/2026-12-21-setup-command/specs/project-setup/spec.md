## MODIFIED Requirements

### Requirement: Permission rules shown, not written
Setup SHALL NOT write Claude Code settings. It SHALL show the allow rules workers need, ready to paste, and say where they go (the project's `.claude/settings.json` or the user's own settings): file edits under `.bobbin/worktrees/**`, `Bash(cd:*)`, `Bash(node:*)`, `Bash(git:*)`, one `Bash(<program>:*)` for each program of the verify steps in `bobbin.yaml`, and the `mcp` entries (`mcp__<server>` or `mcp__<server>__<tool>`). It SHALL report which rules are already present.

#### Scenario: Rules shown
- **WHEN** setup runs and the project has no allow rules for workers
- **THEN** setup prints the rules and where to add them, and no settings file changes

#### Scenario: Rules already present
- **WHEN** the user has added the rules
- **THEN** setup reports them as in place

#### Scenario: MCP rules
- **WHEN** `bobbin.yaml` lists `context7` and `github/get_file_contents`
- **THEN** the shown rules include `mcp__context7` and `mcp__github__get_file_contents`

#### Scenario: Git rule
- **WHEN** setup shows the rules
- **THEN** they include `Bash(git:*)`, and setup says that the worker guard still blocks git commands that write

#### Scenario: Verify programs
- **WHEN** `bobbin.yaml` has a story step `["node", "--test", "test/*.test.js"]` and a component step `["npm", "test"]`
- **THEN** the shown rules include `Bash(node:*)` and `Bash(npm:*)` once each

### Requirement: MCP entries checked against configured servers
Setup SHALL compare the servers named in `bobbin.yaml`'s `mcp` list with the MCP servers available to the current Claude Code session, and SHALL warn about each entry whose server is not available, because workers can only use servers the session already has. A server is available when the session has at least one tool named `mcp__<server>__<tool>`.

#### Scenario: Server not configured
- **WHEN** `bobbin.yaml` lists `playwright` and no `playwright` server is configured for the repository or the user
- **THEN** setup warns that workers cannot use `playwright` until the server is added, and continues

#### Scenario: Server name from session tools
- **WHEN** the session has the tool `mcp__context7__resolve-library-id` and `bobbin.yaml` lists `context7`
- **THEN** setup does not warn about `context7`

### Requirement: Unlisted MCP servers hint
Setup, and `bobbin-scan` when run on its own, SHALL list the MCP servers available to the current Claude Code session that the `mcp` list of `bobbin.yaml` does not name, and SHALL tell the user to add the ones workers should use, for example the server of their IDE. Setup SHALL NOT guess which server is an IDE server and SHALL NOT change any Claude Code or `bobbin.yaml` setting for it. When no MCP server is available at all, setup SHALL say that an editor's own MCP server (JetBrains, VS Code and others) gives workers editing and refactoring tools, and that the user enables it in the editor and adds it with `claude mcp add`, using the command the editor shows.

#### Scenario: Server available but not listed
- **WHEN** Claude Code has a server `jetbrains` and the `mcp` list does not name it
- **THEN** setup lists `jetbrains` as available to the session but not allowed to workers, and shows the entry to add

#### Scenario: Everything listed
- **WHEN** every available server is named in `mcp`
- **THEN** setup shows no hint

#### Scenario: No server at all
- **WHEN** Claude Code has no MCP server in the repository
- **THEN** setup shows the general editor hint and changes no file
