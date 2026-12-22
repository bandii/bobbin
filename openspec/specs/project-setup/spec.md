# project-setup Specification

## Purpose

Defines how `/bobbin:setup` prepares a repository so that Bobbin can run, being safe to run repeatedly. Preparing the machine (tools and plugin install) is the installer's job.

## Requirements

### Requirement: Machine check, not machine install
Setup SHALL check the machine prerequisites the installer covers (Git, Node.js, `openspec` and OpenSpec's skills for Claude Code) and change nothing on the machine. When something required is missing or too old, it SHALL stop, name each item, and tell the user to run the installer (`install/install.ps1` or `install/install.sh`).

#### Scenario: Everything present
- **WHEN** all prerequisites are present at tested versions
- **THEN** setup reports them as ready and continues with the repository

#### Scenario: Tool missing
- **WHEN** `openspec` is not installed
- **THEN** setup stops, says `openspec` is missing, and names the installer command for the user's platform

#### Scenario: Different version
- **WHEN** `openspec` is present at another version than the tested one
- **THEN** setup reports both versions and asks whether to continue

#### Scenario: Newer than tested
- **WHEN** the installed `openspec` is newer than the tested version
- **THEN** setup says Bobbin is not tested with it, names the tested version, and gives the command to install that version, and it makes no network lookup

### Requirement: Initialize OpenSpec
Setup SHALL initialize OpenSpec for Claude Code (`openspec init` with Claude Code selected) when the repository has no OpenSpec root, and SHALL tell the user which files it created. It SHALL use OpenSpec's default skill scope, which keeps the skills machine-wide, and SHALL NOT copy OpenSpec skills into the repository unless the user asks for project scope. Bobbin SHALL NOT run without OpenSpec and its skills.

#### Scenario: Skills missing
- **WHEN** `openspec/` exists but `/openspec-propose` and the other OpenSpec skills are not available to Claude Code
- **THEN** setup stops and tells the user to run the installer, which installs the skills machine-wide

#### Scenario: Fresh repo
- **WHEN** OpenSpec is not initialized
- **THEN** it is initialized and setup lists the generated folders and files

#### Scenario: Already initialized
- **WHEN** OpenSpec is initialized
- **THEN** setup leaves it unchanged

### Requirement: Story rule for OpenSpec tasks
After approval, setup SHALL add a `tasks` rule to `openspec/config.yaml` that tells OpenSpec's own skills to write each `##` group of `tasks.md` in the Bobbin story format, so new changes come out ready for `/bobbin:run`. It SHALL keep the file's other content.

#### Scenario: Rule added
- **WHEN** the user approves the rule
- **THEN** `openspec/config.yaml` contains it and its existing context and rules are unchanged

#### Scenario: Rule declined
- **WHEN** the user declines
- **THEN** setup states that `/bobbin:run` will offer to add the story format to each change, and continues

### Requirement: User's gitignore untouched
Setup SHALL NOT modify the repository's `.gitignore`. The working folder `.bobbin/` SHALL be ignored by its own `.bobbin/.gitignore` (see plugin-packaging), and setup SHALL check that git ignores it.

#### Scenario: Ignore check
- **WHEN** setup finishes
- **THEN** `git check-ignore .bobbin/worktrees` succeeds and the repository's `.gitignore` is unchanged

### Requirement: Configuration through the scan
Setup SHALL run `bobbin-scan` to propose `bobbin.yaml` and SHALL validate the result with the config validator.

#### Scenario: No config yet
- **WHEN** `bobbin.yaml` does not exist
- **THEN** setup runs the scan, the user reviews the proposal, and the written file passes validation

### Requirement: Safe to repeat
Running setup again SHALL report what is already in place, ask only about what is missing, and never overwrite the user's `bobbin.yaml`, OpenSpec config or settings values.

#### Scenario: Second run
- **WHEN** setup is run on a fully set up repo
- **THEN** it reports everything as in place and makes no changes

### Requirement: Closing summary
Setup SHALL end with a summary of what it did and the next steps: start a change with `/bobbin:go <description or file>` and call it again for each next step, or do the steps one by one with `/openspec-propose`, `/bobbin:run <change>` and `/bobbin:report <change>`.

#### Scenario: Summary shown
- **WHEN** setup completes
- **THEN** the summary lists the actions taken and the next steps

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

### Requirement: Bobbin updates are Claude Code's job
Setup SHALL NOT check for newer Bobbin versions or update the plugin. It SHALL tell the user that Claude Code updates plugins, and that the user can turn on auto-update for the `bobbin` marketplace in `/plugin`, or run `claude plugin update bobbin`.

#### Scenario: Pointer shown
- **WHEN** setup runs
- **THEN** its summary has one line with the auto-update switch and the update command, and no version lookup is made

### Requirement: Hints only in setup and scan
The MCP hint SHALL appear in `/bobbin:setup` and `bobbin-scan` only. `/bobbin:run`, `/bobbin:go` and `/bobbin:report` SHALL NOT show it, so a run stays free of warnings the user has already seen.

#### Scenario: Run stays quiet
- **WHEN** the user runs `/bobbin:run <change>` and a configured MCP server is not in `mcp`
- **THEN** the run shows no MCP hint

### Requirement: Skill permission rules shown
Among the allow rules it shows, setup SHALL include one `Skill(<name>)` rule for each entry of `skills.worker` and `skills.planning` in `bobbin.yaml` (see project-config), each rule once. As for every other rule, setup SHALL NOT write it into Claude Code settings.

#### Scenario: Skill rules
- **WHEN** `bobbin.yaml` sets `skills: { worker: [db-migration, my-plugin:api-style], planning: [my-plugin:api-style, doc-review] }`
- **THEN** the shown rules include `Skill(db-migration)`, `Skill(my-plugin:api-style)` and `Skill(doc-review)`, each once, and no settings file changes

#### Scenario: No skills
- **WHEN** `bobbin.yaml` has no `skills` map
- **THEN** no shown rule starts with `Skill(`

### Requirement: Permission reminder for skills in notes
When setup shows the permission rules, it SHALL tell the human to add one `Skill(<name>)` rule for each skill that the `notes` in `bobbin.yaml` name. It SHALL say that setup does not find these names itself. Setup SHALL NOT write the rules.

#### Scenario: Note names a skill
- **WHEN** `notes.worker` names the skill `my-plugin:debug` and setup shows the permission rules
- **THEN** setup says to add a `Skill(<name>)` rule for skills named in notes, and no settings file changes

### Requirement: Lessons rule for OpenSpec tasks
Setup SHALL check whether `openspec/config.yaml` has the lessons rule, which tells OpenSpec's own skills to read `openspec/lessons.md` when it exists. When the rule is missing, setup SHALL show it and, after approval, add it under `rules.tasks` after the story rules. It SHALL keep the file's other content.

#### Scenario: Lessons rule added
- **WHEN** the story rule is present, the lessons rule is missing, and the user approves
- **THEN** `openspec/config.yaml` holds the lessons rule after the story rules, and its other content is unchanged

#### Scenario: Lessons rule declined
- **WHEN** the user declines the lessons rule
- **THEN** setup says that OpenSpec's skills will not read the memo, while the planning step still does, and continues
