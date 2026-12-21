## ADDED Requirements

### Requirement: Setup script
The plugin SHALL contain a setup script that `/bobbin:setup` calls. Its check SHALL read the machine prerequisites, OpenSpec, the story rule, `.bobbin/`, `bobbin.yaml`, permission rules and MCP servers, print one result and exit. The check SHALL change no file. Only a separate call SHALL write, and it SHALL write only `.bobbin/.gitignore`. The script SHALL take server names only, never paths or free text.

#### Scenario: Check changes nothing
- **WHEN** the setup script checks a repository without OpenSpec, `bobbin.yaml` or `.bobbin/`
- **THEN** it prints one result that names each missing part, and `git status` is the same as before

#### Scenario: Ignore folder created
- **WHEN** the setup script is called to prepare `.bobbin/` in a repository without it
- **THEN** `.bobbin/.gitignore` exists, `git check-ignore .bobbin/worktrees` succeeds, and the repository's `.gitignore` is unchanged

#### Scenario: Second call changes nothing
- **WHEN** the setup script prepares `.bobbin/` a second time
- **THEN** no file changes and the result says the folder was already in place

#### Scenario: Bad arguments
- **WHEN** the setup script is called with an unknown option or a server name with a path separator
- **THEN** it prints a result with an error, changes nothing, and exits with the error code
