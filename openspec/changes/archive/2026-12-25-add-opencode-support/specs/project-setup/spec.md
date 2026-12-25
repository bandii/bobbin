# Spec Delta

## ADDED Requirements

### Requirement: Setup uses the current host
`/bobbin:setup` SHALL identify whether it runs in Claude Code or OpenCode and SHALL check only that host. The Claude plugin SHALL provide the Claude setup, and the OpenCode package SHALL provide the OpenCode setup. Setup SHALL NOT install, enable or update the other host. Existing repositories SHALL keep their configuration and story rules.

#### Scenario: Claude setup
- **WHEN** a user runs setup in Claude Code
- **THEN** setup performs the existing Claude checks and does not check for OpenCode

#### Scenario: OpenCode setup
- **WHEN** a user runs setup in OpenCode
- **THEN** setup performs the OpenCode checks and does not read or write Claude settings

## MODIFIED Requirements

### Requirement: Machine check with consent to install OpenSpec
Setup SHALL check Git, Node.js, `openspec` and OpenSpec skills for the current host. OpenCode setup SHALL also check its version, idle hook, model mappings and available models. For a missing or older `openspec` and for missing skills, setup SHALL show the exact command and run it only after approval. It SHALL NOT install Git, Node.js or a host. It SHALL name a missing or old item and its download page, then stop.

#### Scenario: Everything present
- **WHEN** all prerequisites are present at tested versions
- **THEN** setup reports them as ready and continues with the repository

#### Scenario: Tool missing
- **WHEN** `openspec` is not installed and the user agrees to the shown `npm install -g @fission-ai/openspec@<tested>` command
- **THEN** setup runs it, checks again, and continues when `openspec` is ready

#### Scenario: Install declined
- **WHEN** `openspec` is not installed and the user declines
- **THEN** setup changes nothing, names the command to run by hand, and stops

#### Scenario: Install fails
- **WHEN** the install command fails, for example because the npm folder needs other rights
- **THEN** setup shows the command and its error, does not try `sudo` or another method, and stops

#### Scenario: Node.js too old
- **WHEN** Node.js is older than the minimum version
- **THEN** setup shows both versions and the Node.js download page, and stops

#### Scenario: Check cannot start
- **WHEN** the check fails because Node.js or Git is not found
- **THEN** setup names the missing program and its download page, and stops

#### Scenario: Different version
- **WHEN** `openspec` is present at an older version than the tested one
- **THEN** setup reports both versions and asks whether to install the tested version, continue, or stop

#### Scenario: Newer than tested
- **WHEN** the installed `openspec` is newer than the tested version
- **THEN** setup says Bobbin is not tested with it, names the tested version, gives the command to install that version, and asks whether to continue, and it makes no network lookup

#### Scenario: Plugin installed from a marketplace
- **WHEN** the plugin was installed from a marketplace and the user has no clone of the Bobbin repository
- **THEN** every command and page that setup names works without that clone

#### Scenario: OpenCode missing or unsupported
- **WHEN** OpenCode is absent, older than the tested version, or lacks the required idle hook
- **THEN** OpenCode setup names the problem and the tested version, installs nothing, and stops before repository changes

### Requirement: Initialize OpenSpec
Setup SHALL initialize OpenSpec for the current host when the repository has no OpenSpec root. It SHALL use `openspec init --tools claude --scope global --no-animation --no-copilot-cloud` for Claude Code and `openspec init --tools opencode --scope global --no-animation --no-copilot-cloud` for OpenCode. It SHALL tell the user which files were created. When only the skills are missing, it SHALL offer the same host-specific command. Bobbin SHALL NOT run without OpenSpec and its skills.

#### Scenario: Skills missing
- **WHEN** `openspec/` exists but `/openspec-propose` and the other OpenSpec skills are not available to Claude Code, and the user agrees
- **THEN** setup installs the skills machine-wide, the files in `openspec/` stay unchanged, and setup continues

#### Scenario: Skills missing in OpenCode
- **WHEN** `openspec/` exists but the propose or archive skill is not available to OpenCode, and the user agrees
- **THEN** setup installs the OpenCode skills machine-wide, the files in `openspec/` stay unchanged, and setup continues

#### Scenario: One skill missing
- **WHEN** `openspec-propose` is installed and `openspec-archive-change` is not
- **THEN** setup reports the skills as missing and offers the current host's command

#### Scenario: Skills declined
- **WHEN** the skills are missing and the user declines
- **THEN** setup names the command to run by hand and stops

#### Scenario: Fresh repo
- **WHEN** OpenSpec is not initialized
- **THEN** it is initialized and setup lists the generated folders and files

#### Scenario: Fresh repo without skills
- **WHEN** OpenSpec is not initialized, its skills are missing, and the user agrees
- **THEN** one command does both, and setup asks only once

#### Scenario: OpenSpec set to project scope
- **WHEN** the user's OpenSpec settings or environment choose project scope and setup runs `openspec init`
- **THEN** the skills are installed machine-wide and the repository gets no skill files

#### Scenario: Repository has its own skills
- **WHEN** the repository already holds OpenSpec skills and `openspec/` is initialized
- **THEN** setup counts them as installed and does not move or remove them

#### Scenario: Already initialized
- **WHEN** OpenSpec is initialized and its skills are installed for the current host
- **THEN** setup leaves it unchanged

### Requirement: Permission rules shown, not written
Setup SHALL NOT write host settings. For Claude Code it SHALL show the existing `.claude/settings.json` rules for worktree edits, `cd`, `node`, `git`, verify programs and MCP. For OpenCode it SHALL show equivalent ordered V2 objects for `opencode.json(c)`, including `edit`, `shell`, MCP actions and `external_directory`. It SHALL report which rules are present.

#### Scenario: Rules shown
- **WHEN** setup runs in Claude Code and the project has no allow rules for workers
- **THEN** setup prints the Claude rules and where to add them, and no settings file changes

#### Scenario: OpenCode rules shown
- **WHEN** setup runs in OpenCode and worker permissions are missing
- **THEN** setup prints ordered V2 permission objects and where to add them, and no settings file changes

#### Scenario: Rules already present
- **WHEN** the user has added the rules for the current host
- **THEN** setup reports them as in place

#### Scenario: MCP rules
- **WHEN** `bobbin.yaml` lists `context7` and `github/get_file_contents`
- **THEN** the shown rules use `mcp__context7` and `mcp__github__get_file_contents` for Claude, or the matching V2 actions for OpenCode

#### Scenario: Git rule
- **WHEN** setup shows the Claude rules
- **THEN** they include `Bash(git:*)`, and setup says that the worker guard still blocks git commands that write

#### Scenario: Verify programs
- **WHEN** `bobbin.yaml` has a story step `["node", "--test", "test/*.test.js"]` and a component step `["npm", "test"]`
- **THEN** the shown rules allow those programs once each in the current host's syntax

### Requirement: MCP entries checked against configured servers
Setup SHALL compare the servers named in `bobbin.yaml`'s `mcp` list with the MCP servers available to the current host session, and SHALL warn about each entry whose server is not available. Claude Code availability SHALL come from tools named `mcp__<server>__<tool>`. OpenCode availability SHALL come from its MCP registry.

#### Scenario: Server not configured
- **WHEN** `bobbin.yaml` lists `playwright` and no `playwright` server is configured for the repository or the user
- **THEN** setup warns that workers cannot use `playwright` until the server is added, and continues

#### Scenario: Server name from session tools
- **WHEN** the Claude session has the tool `mcp__context7__resolve-library-id` and `bobbin.yaml` lists `context7`
- **THEN** setup does not warn about `context7`

#### Scenario: Server name from OpenCode
- **WHEN** OpenCode's MCP registry has a connected `context7` server and `bobbin.yaml` lists `context7`
- **THEN** setup does not warn about `context7`

### Requirement: Unlisted MCP servers hint
Setup, and `bobbin-scan` when run on its own, SHALL list the MCP servers available to the current host that the `mcp` list of `bobbin.yaml` does not name, and SHALL tell the user to add the ones workers should use. Setup SHALL NOT guess which server is an IDE server and SHALL NOT change any host or `bobbin.yaml` setting for it. When no MCP server is available, it SHALL give the editor hint and the current host's documented MCP command.

#### Scenario: Server available but not listed
- **WHEN** the current host has a server `jetbrains` and the `mcp` list does not name it
- **THEN** setup lists `jetbrains` as available but not allowed to workers, and shows the entry to add

#### Scenario: Everything listed
- **WHEN** every available server is named in `mcp`
- **THEN** setup shows no hint

#### Scenario: No server at all
- **WHEN** Claude Code has no MCP server in the repository
- **THEN** setup shows the general editor hint with `claude mcp add` and changes no file

#### Scenario: No server in OpenCode
- **WHEN** OpenCode has no MCP server in the repository
- **THEN** setup shows the general editor hint with `opencode mcp add` and changes no file

### Requirement: Bobbin updates are Claude Code's job
Setup SHALL NOT check for newer Bobbin versions or update the plugin. For Claude Code it SHALL point to auto-update in `/plugin` or `claude plugin update bobbin@<marketplace>`. For OpenCode it SHALL point to `opencode plugin check` and `opencode plugin update` for the installed package. It SHALL NOT assume the marketplace or package target.

#### Scenario: Pointer shown
- **WHEN** setup runs in Claude Code
- **THEN** its summary has the existing auto-update switch and update command, and no version lookup is made

#### Scenario: OpenCode pointer shown
- **WHEN** setup runs in OpenCode
- **THEN** its summary names the OpenCode plugin check and update commands, and no version lookup is made

### Requirement: Skill permission rules shown
Among the allow rules it shows, setup SHALL include one permission for each entry of `skills.worker` and `skills.planning` in `bobbin.yaml`, each once. Claude Code SHALL use `Skill(<name>)`. OpenCode SHALL use an ordered object with action `skill`, the entry as resource and effect `allow`. Setup SHALL NOT write either host's settings.

#### Scenario: Skill rules
- **WHEN** `bobbin.yaml` sets `skills: { worker: [db-migration, my-plugin:api-style], planning: [my-plugin:api-style, doc-review] }` and setup runs in Claude Code
- **THEN** the shown rules include `Skill(db-migration)`, `Skill(my-plugin:api-style)` and `Skill(doc-review)`, each once, and no settings file changes

#### Scenario: OpenCode skill rules
- **WHEN** the same config is used and setup runs in OpenCode
- **THEN** the shown rules include one V2 `skill` allow object for each distinct entry, and no settings file changes

#### Scenario: No skills
- **WHEN** `bobbin.yaml` has no `skills` map
- **THEN** no shown rule grants a skill
