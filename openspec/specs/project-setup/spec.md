# project-setup Specification

## Purpose

Defines how `/bobbin:setup` prepares a repository so that Bobbin can run, being safe to run repeatedly. Preparing the machine (tools and plugin install) is the installer's job.

## Requirements

### Requirement: Machine check with consent to install OpenSpec
Setup SHALL check Git, Node.js, `openspec` and OpenSpec's skills for Claude Code. For a missing or older `openspec` and for missing skills, it SHALL show the exact command and run it only after the user agrees. It SHALL NOT install Git or Node.js; when one is missing or too old, it SHALL name it, say where to get it, and stop. It SHALL NOT refer to files outside the plugin.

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

### Requirement: Initialize OpenSpec
Setup SHALL initialize OpenSpec for Claude Code (`openspec init` with Claude Code selected) when the repository has no OpenSpec root, and SHALL tell the user which files it created. It SHALL always name OpenSpec's global skill scope in the command, so the skills are installed machine-wide, and SHALL NOT add OpenSpec skills to the repository. When only the skills are missing, it SHALL offer the same command. Bobbin SHALL NOT run without OpenSpec and its skills.

#### Scenario: Skills missing
- **WHEN** `openspec/` exists but `/openspec-propose` and the other OpenSpec skills are not available to Claude Code, and the user agrees
- **THEN** setup installs the skills machine-wide, the files in `openspec/` stay unchanged, and setup continues

#### Scenario: One skill missing
- **WHEN** `openspec-propose` is installed and `openspec-archive-change` is not
- **THEN** setup reports the skills as missing and offers the same command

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
- **WHEN** OpenSpec is initialized and its skills are installed
- **THEN** setup leaves it unchanged

### Requirement: Story rule for OpenSpec tasks
After approval, setup SHALL add a `tasks` rule to `openspec/config.yaml` that tells OpenSpec's own skills to write each `##` group of `tasks.md` in the Bobbin story format, so new changes come out ready for `/bobbin:run`. The rule SHALL forbid `##` groups that are not stories, such as `## Workflow follow-up`, and SHALL send such notes to `design.md`. It SHALL keep the file's other content.

#### Scenario: Rule added
- **WHEN** the user approves the rule
- **THEN** `openspec/config.yaml` contains it and its existing context and rules are unchanged

#### Scenario: Rule declined
- **WHEN** the user declines
- **THEN** setup states that `/bobbin:run` will offer to add the story format to each change, and continues

#### Scenario: Follow-up notes
- **WHEN** the rule is in place and OpenSpec writes a change that needs a step after the archive
- **THEN** the rule tells it to write that step in `design.md` and to add no `## Workflow follow-up` group to `tasks.md`

### Requirement: User's gitignore untouched
Setup SHALL NOT modify the repository's `.gitignore`. The working folder `.bobbin/` SHALL be ignored by its own `.bobbin/.gitignore` (see plugin-packaging), and setup SHALL check that git ignores it.

#### Scenario: Ignore check
- **WHEN** setup finishes
- **THEN** `git check-ignore .bobbin/worktrees` succeeds and the repository's `.gitignore` is unchanged

### Requirement: Configuration through the scan
Setup SHALL run `bobbin-scan` to propose `bobbin.yaml` and SHALL validate the result with the config validator. Setup SHALL show the validator's warnings, including tracked files that belong to no component.

#### Scenario: No config yet
- **WHEN** `bobbin.yaml` does not exist
- **THEN** setup runs the scan, the user reviews the proposal, and the written file passes validation

#### Scenario: Unowned file in a valid config
- **WHEN** `bobbin.yaml` is valid and the tracked file `assets/logo.png` belongs to no component
- **THEN** setup shows a warning that names `assets/logo.png` and says that stories cannot change it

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
Setup SHALL NOT check for newer Bobbin versions or update the plugin. It SHALL tell the user that Claude Code updates plugins, and that the user can turn on auto-update in `/plugin` for the marketplace Bobbin came from, or run `claude plugin update bobbin@<marketplace>`. It SHALL NOT assume the name of that marketplace.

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

### Requirement: Telemetry opt-out offered, never forced
Setup SHALL offer the telemetry opt-out once, and SHALL write nothing without a yes. It SHALL name both variables and what each does: `OPENSPEC_TELEMETRY=0`, which stops OpenSpec from sending anonymous usage data, and `DO_NOT_TRACK=1`, the convention other command line tools may honor. It SHALL report whether the variables are already set, and SHALL NOT ask when both are. It SHALL offer the places it can write: on Windows the user environment through `setx`, elsewhere the startup files of the shells it finds, with the login shell first. It SHALL also offer to show the lines so the human adds them, and to skip. Only the setup script SHALL write a startup file, only for the place the human picked, and it SHALL write a marked block it can find again. Writing SHALL be safe to repeat. Bobbin SHALL NOT set these variables behind the human's back, in a hook or anywhere else.

#### Scenario: Variables are not set
- **WHEN** setup runs and neither variable is set
- **THEN** setup names both variables, offers the startup files it found, "show me the lines" and "skip", and changes nothing until the human picks

#### Scenario: Human picks a file
- **WHEN** the human picks a startup file
- **THEN** the script appends one marked block with both lines, in the syntax of that shell, and setup says a new shell and a new Claude Code session see them

#### Scenario: Asked twice
- **WHEN** the opt-out is written and setup runs again
- **THEN** the block is not added a second time, and nothing else changes

#### Scenario: Human has chosen already
- **WHEN** both variables are set in the environment
- **THEN** setup says so in one line and asks nothing

#### Scenario: Human declines
- **WHEN** the human skips
- **THEN** no file changes, and setup says OpenSpec keeps sending anonymous usage data

### Requirement: Lessons rule for OpenSpec tasks
Setup SHALL check whether `openspec/config.yaml` has the lessons rule, which tells OpenSpec's own skills to read `openspec/lessons.md` when it exists. When the rule is missing, setup SHALL show it and, after approval, add it under `rules.tasks` after the story rules. It SHALL keep the file's other content.

#### Scenario: Lessons rule added
- **WHEN** the story rule is present, the lessons rule is missing, and the user approves
- **THEN** `openspec/config.yaml` holds the lessons rule after the story rules, and its other content is unchanged

#### Scenario: Lessons rule declined
- **WHEN** the user declines the lessons rule
- **THEN** setup says that OpenSpec's skills will not read the memo, while the planning step still does, and continues

### Requirement: Older standalone OpenSpec CLI
When the installed `openspec` is older than the tested version and is the standalone CLI, setup SHALL name `openspec install <tested>` as the way to update it, for the user to run. Before the user chooses, setup SHALL warn that the npm command adds a second copy and that the order of `PATH` decides which one runs. Setup SHALL NOT install or update the standalone CLI.

#### Scenario: Standalone CLI is older
- **WHEN** the standalone CLI is older than the tested version
- **THEN** setup shows both versions, `openspec install <tested>` and the warning about a second copy, and then asks whether to install the tested version with npm, continue, or stop

#### Scenario: npm package is older
- **WHEN** the npm package is older than the tested version
- **THEN** setup shows both versions and the npm command, and gives no warning about a second copy

#### Scenario: Standalone CLI at the tested version
- **WHEN** the standalone CLI is installed at the tested version
- **THEN** setup uses it and asks nothing about it
