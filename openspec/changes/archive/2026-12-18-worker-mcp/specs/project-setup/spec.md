## REMOVED Requirements

### Requirement: Permission rules for workers
**Reason**: Setup no longer writes Claude Code settings; Claude Code settings belong to the user.
**Migration**: Setup shows the rules instead (see "Permission rules shown, not written"); add them to `.claude/settings.json` or your user settings yourself.

## ADDED Requirements

### Requirement: Permission rules shown, not written
Setup SHALL NOT write Claude Code settings. It SHALL show the allow rules workers need, ready to paste, and say where they go (the project's `.claude/settings.json` or the user's own settings): file edits under `.bobbin/worktrees/**`, the verify commands named in `bobbin.yaml`, read-only git commands, and the `mcp` entries (`mcp__<server>` or `mcp__<server>__<tool>`). It SHALL report which rules are already present.

#### Scenario: Rules shown
- **WHEN** setup runs and the project has no allow rules for workers
- **THEN** setup prints the rules and where to add them, and no settings file changes

#### Scenario: Rules already present
- **WHEN** the user has added the rules
- **THEN** setup reports them as in place

#### Scenario: MCP rules
- **WHEN** `bobbin.yaml` lists `context7` and `github/get_file_contents`
- **THEN** the shown rules include `mcp__context7` and `mcp__github__get_file_contents`

### Requirement: MCP entries checked against configured servers
Setup SHALL compare the servers named in `bobbin.yaml`'s `mcp` list with the MCP servers available to Claude Code in the repository, and SHALL warn about each entry whose server is not available, because workers can only use servers the session already has.

#### Scenario: Server not configured
- **WHEN** `bobbin.yaml` lists `playwright` and no `playwright` server is configured for the repository or the user
- **THEN** setup warns that workers cannot use `playwright` until the server is added, and continues
