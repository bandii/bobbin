# Spec Delta

## ADDED Requirements

### Requirement: Explicit host selection
The shared installer SHALL accept `--host claude`, `--host opencode` and `--host both`. Without `--host`, it SHALL select Claude Code and preserve its existing behavior. The option SHALL work with `--check` and `--yes`.

#### Scenario: Default host
- **WHEN** the installer runs without `--host`
- **THEN** it checks and installs only the Claude Code target

#### Scenario: Both hosts
- **WHEN** the installer runs with `--host both`
- **THEN** it checks common prerequisites once and reports the Claude Code and OpenCode targets separately

#### Scenario: Unknown host
- **WHEN** `--host` has another value or no value
- **THEN** the installer shows the accepted values and changes nothing

### Requirement: OpenCode settings use native commands
The installer SHALL register the OpenCode package only through `opencode plugin add @bandii/bobbin@<version>`, with the user's consent. The version SHALL be the version of the export in the same clone. It SHALL NOT edit `opencode.json`, `opencode.jsonc`, permission rules or MCP servers itself.

#### Scenario: OpenCode plugin installed
- **WHEN** the user approves the shown OpenCode package command
- **THEN** the installer runs only that plugin command for the OpenCode target and writes no OpenCode configuration file itself

### Requirement: OpenCode package not published yet
When npm does not offer the needed version of the OpenCode package, the installer SHALL report the OpenCode target as missing and point to the steps for loading it from a clone. It SHALL NOT install another version.

#### Scenario: Version not on npm
- **WHEN** the user approves the OpenCode command and npm does not offer that version
- **THEN** the summary shows the command's output and the section of the quick start for loading from a clone, and the exit code is non-zero

## MODIFIED Requirements

### Requirement: Machine prerequisites
The installer SHALL check Git (Git for Windows on Windows), Node.js at or above the minimum version in `tested-versions.json`, npm and the `openspec` CLI at the tested version. For each selected host it SHALL check the host CLI, OpenSpec's skills for that host, and the Bobbin plugin installed and enabled there. OpenCode checks SHALL use the tested V2 version and native package inventory. It SHALL report each item as present, missing, or at another version than tested.

#### Scenario: Everything present
- **WHEN** every item is present at a tested version
- **THEN** the installer prints a table with every item marked ready and exits with code 0

#### Scenario: Old Node.js
- **WHEN** Node.js is older than the minimum version
- **THEN** the item is reported as too old with both versions, and the installer offers an upgrade

#### Scenario: OpenCode target missing
- **WHEN** `--host opencode` or `--host both` is selected and OpenCode or its Bobbin package is missing
- **THEN** the OpenCode target is reported missing with its fix, independently of the Claude target

### Requirement: Install only with consent
For each missing item the installer SHALL show the exact command and run it only after the user agrees, or without asking when `--yes` is given. It SHALL use `winget` on Windows, `brew` on macOS, and `apt-get` or `dnf` on Linux for Git and Node.js, npm for `openspec`, `claude plugin marketplace add` and `claude plugin install` for Claude Code, and `opencode plugin add` for OpenCode. It SHALL NOT install a host itself; when a selected host is missing, it SHALL say where to get it and stop.

#### Scenario: Missing tool approved
- **WHEN** `openspec` is missing and the user approves the shown `npm install -g @fission-ai/openspec@<tested>` command
- **THEN** the installer runs it and verifies `openspec --version`

#### Scenario: OpenCode plugin approved
- **WHEN** the OpenCode package is missing and the user approves the shown `opencode plugin add @bandii/bobbin@<version>` command
- **THEN** the installer runs it and checks that OpenCode loads Bobbin's native server part

#### Scenario: No known package manager
- **WHEN** a Linux machine has neither `apt-get` nor `dnf`
- **THEN** the installer prints what to install by hand and continues with the remaining checks

#### Scenario: Install fails
- **WHEN** an install command fails
- **THEN** the installer shows the command and its output, marks the item missing, and does not report success

### Requirement: Loud about what is missing
The installer SHALL end with a summary that lists every missing or wrong item for each selected host, with the command or link that fixes it, and SHALL exit with a non-zero code when anything required is missing. With `--check` it SHALL only check and report, and change nothing.

#### Scenario: Plugin missing
- **WHEN** the Bobbin plugin is not installed in Claude Code and Claude is selected
- **THEN** the summary shows it as missing with the two `claude plugin` commands, and the exit code is non-zero

#### Scenario: OpenCode plugin missing
- **WHEN** the Bobbin package is not installed in OpenCode and OpenCode is selected
- **THEN** the summary shows it as missing with the `opencode plugin add` command, and the exit code is non-zero

#### Scenario: Check only
- **WHEN** the user runs the installer with `--check`
- **THEN** nothing is installed and the report and exit code are the same as without changes

### Requirement: Optional companions are named, not required
For a Claude target the installer SHALL list optional companions, such as other Claude Code plugins that Bobbin can use when present, as optional, and SHALL NOT fail or install them unless the user asks. The default Claude companions SHALL be memsearch and Compound Engineering. For an OpenCode target it SHALL name only companions that are available and useful in OpenCode. No absent companion SHALL affect the exit code.

#### Scenario: Optional plugin absent
- **WHEN** an optional companion is not installed
- **THEN** it is shown as optional and absent, and the exit code is unaffected

#### Scenario: Compound Engineering absent
- **WHEN** the installer runs with Claude selected and `--yes`, and Compound Engineering is not installed
- **THEN** the summary shows it as optional and absent with its two install commands, and the installer does not install it

#### Scenario: Compound Engineering present
- **WHEN** `compound-engineering@compound-engineering-plugin` is installed and enabled in Claude Code
- **THEN** the summary shows it as ready for the Claude target

#### Scenario: OpenCode target
- **WHEN** only OpenCode is selected
- **THEN** no Claude-only companion is offered or installed

### Requirement: Claude Code settings untouched
For a Claude target the installer SHALL NOT edit Claude Code settings files. It SHALL register the plugin only through `claude plugin marketplace add` and `claude plugin install`, with the user's consent, and leave permission rules and MCP servers to the user.

#### Scenario: Plugin installed
- **WHEN** the installer installs the Bobbin plugin in Claude Code
- **THEN** it runs only the two `claude plugin` commands and writes no `settings.json` itself
