# plugin-packaging Specification

## Purpose

Defines how the Bobbin plugin is packaged, installed and loaded by Claude Code, what it contains, and the portability rules its hook scripts follow on Windows, macOS and Linux.

## Requirements

### Requirement: Installable from a marketplace
The repository SHALL provide a plugin marketplace file so that Bobbin installs with the standard Claude Code plugin commands and loads without errors.

#### Scenario: Install with the CLI
- **WHEN** a user runs `claude plugin marketplace add <source>` and `claude plugin install bobbin@<marketplace>`
- **THEN** the plugin installs, `claude plugin list` shows it enabled, and `claude plugin validate` reports no errors

#### Scenario: Load from a local directory
- **WHEN** a developer starts Claude Code with `--plugin-dir <plugin folder>`
- **THEN** the plugin's commands, skills, agent and hooks are available without installing

### Requirement: Part inventory
The plugin SHALL contain the commands `/bobbin:setup`, `/bobbin:run` and `/bobbin:report`, the skills `bobbin-scan`, planning (used by the run) and conductor, the agent `bobbin-worker`, and hook registrations for `verify-gate`, `worker-guard` and `archive-gate`. It SHALL NOT contain its own CLI, background runner, daemon or server. The plugin SHALL live in its own folder of the repository (`plugin/`), separate from the installer (`install/`) and from the OpenSpec files used to develop Bobbin.

#### Scenario: Parts are discoverable
- **WHEN** the plugin is loaded in a session
- **THEN** each command is listed under the `bobbin:` namespace and the agent is available as `bobbin:bobbin-worker`

### Requirement: Only OpenSpec and git as companions
Bobbin SHALL depend on Claude Code, OpenSpec, git and Node.js only. It SHALL NOT require a ticket store, database or any other tool to hold state; the state of a run SHALL be the OpenSpec change files and git.

#### Scenario: No extra tool
- **WHEN** a repo has Claude Code, OpenSpec, git and Node.js
- **THEN** every Bobbin command can run without installing anything else

### Requirement: Git-ignored working folder
Bobbin SHALL keep everything it writes outside the OpenSpec change files and git history in `.bobbin/` in the repository root: story worktrees under `.bobbin/worktrees/`, epic worktrees under `.bobbin/epics/`, and the verify gate's retry counters under `.bobbin/gate/`. Whatever first creates the folder SHALL also create `.bobbin/.gitignore` containing `*`, so git ignores the folder without changes to the user's `.gitignore`. Nothing in `.bobbin/` SHALL be needed to understand the state of a run; deleting it outside a run SHALL lose only scratch data.

#### Scenario: Folder ignored
- **WHEN** Bobbin creates `.bobbin/` in a repo
- **THEN** `.bobbin/.gitignore` contains `*` and `git status` shows nothing under `.bobbin/`

#### Scenario: Folder deleted between runs
- **WHEN** the user deletes `.bobbin/` while no run is active
- **THEN** the next `/bobbin:run` recreates it and continues from `tasks.md` and git

### Requirement: Node-only hook scripts
Hook scripts SHALL be Node.js scripts invoked from the plugin's hook registration through `${CLAUDE_PLUGIN_ROOT}`. The plugin SHALL NOT contain `.sh` or `.ps1` files, and hook scripts SHALL NOT require any npm install at runtime.

#### Scenario: No shell scripts
- **WHEN** the plugin folder is scanned for `.sh` and `.ps1` files
- **THEN** none are found

#### Scenario: Runs on a fresh machine
- **WHEN** a hook script runs on a machine that has Node.js but has never run `npm install` for the plugin
- **THEN** the script starts and reads its input without a missing-module error

### Requirement: Path and input normalization
The shared hook library SHALL accept paths in both Windows (backslash) and POSIX (`/`, `/c/...`, `/tmp/...`) forms and SHALL compare and return them in one normalized form. It SHALL parse hook input JSON and tolerate fields it does not know.

#### Scenario: Windows path in hook input
- **WHEN** hook input contains `cwd` as `C:\Users\dev\repo`
- **THEN** the library treats it as equal to `C:/Users/dev/repo`

#### Scenario: Unknown input field
- **WHEN** hook input contains a field the library does not know
- **THEN** parsing succeeds and the field is ignored

### Requirement: Bundled readers
The shared library SHALL load `bobbin.yaml` with a YAML parser bundled inside the plugin, and SHALL read the stories of a change's `tasks.md` with the same parser that the story validator uses.

#### Scenario: Load repo config
- **WHEN** a hook script asks for the configuration of a repo that has a valid `bobbin.yaml`
- **THEN** it receives the parsed data, and a missing file is reported as "no configuration" and not as a crash

### Requirement: Model list
The plugin SHALL ship one `models.json` that lists the Claude Code model aliases Bobbin accepts, ordered from weakest to strongest, with a price per token type and the date the prices were taken. The config validator, the conductor and the report SHALL all read this file.

#### Scenario: Order used
- **WHEN** the conductor must pick the stronger of `haiku` and `sonnet`
- **THEN** it picks the one listed later in `models.json`

### Requirement: Tested versions
The plugin SHALL ship a `tested-versions.json` that names the OpenSpec version it was tested with and the minimum Node.js version, for use by the installer and setup.

#### Scenario: Versions are readable
- **WHEN** the installer or `/bobbin:setup` reads `tested-versions.json`
- **THEN** it obtains one version string for `openspec` and a minimum version for `node`
