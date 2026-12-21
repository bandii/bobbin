## MODIFIED Requirements

### Requirement: Permission rules shown, not written
Setup SHALL NOT write Claude Code settings. It SHALL show the allow rules workers need, ready to paste, and say where they go (the project's `.claude/settings.json` or the user's own settings): file edits under `.bobbin/worktrees/**`, the verify commands named in `bobbin.yaml`, read-only git commands, the `mcp` entries (`mcp__<server>` or `mcp__<server>__<tool>`), and the `skills` entries (`Skill(<name>)`). It SHALL report which rules are already present.

#### Scenario: Rules shown
- **WHEN** setup runs and the project has no allow rules for workers
- **THEN** setup prints the rules and where to add them, and no settings file changes

#### Scenario: Rules already present
- **WHEN** the user has added the rules
- **THEN** setup reports them as in place

#### Scenario: MCP rules
- **WHEN** `bobbin.yaml` lists `context7` and `github/get_file_contents`
- **THEN** the shown rules include `mcp__context7` and `mcp__github__get_file_contents`

#### Scenario: Skill rules
- **WHEN** `bobbin.yaml` sets `skills: [db-migration, my-plugin:api-style]`
- **THEN** the shown rules include `Skill(db-migration)` and `Skill(my-plugin:api-style)`
