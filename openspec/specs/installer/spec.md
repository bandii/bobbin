# installer Specification

## Purpose

Defines the install scripts that prepare a machine for Bobbin on Windows, macOS and Linux: they check and install the prerequisites, install the Bobbin plugin into Claude Code, and loudly report anything still missing. Preparing a repository is left to `/bobbin:setup`.

## Requirements

### Requirement: One installer per platform family
The repository SHALL provide `install/install.ps1` for Windows and `install/install.sh` for macOS and Linux. Both SHALL be small bootstraps that make sure Git and Node.js are present and then hand over to one shared Node script, `install/install.js`, which does all further checks and installs. The installer SHALL live outside the plugin folder, so the plugin itself keeps no `.sh` or `.ps1` files.

#### Scenario: Windows
- **WHEN** a user runs `install/install.ps1` in PowerShell on a machine with Git and Node.js
- **THEN** it starts `install/install.js` with the same arguments

#### Scenario: Linux
- **WHEN** a user runs `sh install/install.sh` on Linux
- **THEN** it behaves like on macOS, using the Linux package manager where one is needed

### Requirement: Machine prerequisites
The installer SHALL check: Git (Git for Windows on Windows), Node.js at or above the minimum version in `tested-versions.json`, npm, the Claude Code CLI, the `openspec` CLI at the tested version, OpenSpec's skills available to Claude Code, and the Bobbin plugin installed and enabled in Claude Code. It SHALL report each item as present, missing, or at another version than tested.

#### Scenario: Everything present
- **WHEN** every item is present at a tested version
- **THEN** the installer prints a table with every item marked ready and exits with code 0

#### Scenario: Old Node.js
- **WHEN** Node.js is older than the minimum version
- **THEN** the item is reported as too old with both versions, and the installer offers an upgrade

### Requirement: Install only with consent
For each missing item the installer SHALL show the exact command and run it only after the user agrees, or without asking when `--yes` is given. It SHALL use `winget` on Windows, `brew` on macOS, and `apt-get` or `dnf` on Linux for Git and Node.js, npm for `openspec`, and `claude plugin marketplace add` and `claude plugin install` for the Bobbin plugin. It SHALL NOT install Claude Code itself; when it is missing, it SHALL say where to get it and stop.

#### Scenario: Missing tool approved
- **WHEN** `openspec` is missing and the user approves the shown `npm install -g @fission-ai/openspec@<tested>` command
- **THEN** the installer runs it and verifies `openspec --version`

#### Scenario: No known package manager
- **WHEN** a Linux machine has neither `apt-get` nor `dnf`
- **THEN** the installer prints what to install by hand and continues with the remaining checks

#### Scenario: Install fails
- **WHEN** an install command fails
- **THEN** the installer shows the command and its output, marks the item missing, and does not report success

### Requirement: Newer OpenSpec is kept
When the installed `openspec` is newer than the tested version, the installer SHALL report it as newer with both versions and SHALL NOT replace it, also with `--yes`. The summary SHALL list it as not as tested, with the command that installs the tested version. A newer `openspec` SHALL NOT make the exit code non-zero. When the installed `openspec` is older than the tested version, the installer SHALL offer the tested version as for a missing item.

#### Scenario: Newer OpenSpec with --yes
- **WHEN** `openspec` 2.5.0 is installed, 2.4.1 is tested, and the installer runs with `--yes`
- **THEN** it runs no npm command, shows the item as newer with both versions, and exits with code 0

#### Scenario: Newer OpenSpec without --yes
- **WHEN** `openspec` is newer than tested and the installer runs without options
- **THEN** it does not ask to install OpenSpec, and the summary shows the command that installs the tested version

#### Scenario: Older OpenSpec with --yes
- **WHEN** `openspec` 2.3.0 is installed, 2.4.1 is tested, and the installer runs with `--yes`
- **THEN** it runs `npm install -g @fission-ai/openspec@2.4.1` and checks the version again

### Requirement: Loud about what is missing
The installer SHALL end with a summary that lists every missing or wrong item in a clearly marked block, with the command or link that fixes it, and SHALL exit with a non-zero code when anything required is missing. With `--check` it SHALL only check and report, and change nothing.

#### Scenario: Plugin missing
- **WHEN** the Bobbin plugin is not installed in Claude Code
- **THEN** the summary shows it as missing with the two `claude plugin` commands, and the exit code is non-zero

#### Scenario: Check only
- **WHEN** the user runs the installer with `--check`
- **THEN** nothing is installed and the report and exit code are the same as without changes

### Requirement: Optional companions are named, not required
The installer SHALL list optional companions, such as other Claude Code plugins that Bobbin can use when present, as optional, and SHALL NOT fail or install them unless the user asks. The default companions SHALL be memsearch and Compound Engineering. For an absent companion the installer SHALL show the commands that install it.

#### Scenario: Optional plugin absent
- **WHEN** an optional plugin is not installed
- **THEN** it is shown as optional and absent, and the exit code is unaffected

#### Scenario: Compound Engineering absent
- **WHEN** the installer runs with `--yes` and Compound Engineering is not installed
- **THEN** the summary shows it as optional and absent with its two install commands, and the installer does not install it

#### Scenario: Compound Engineering present
- **WHEN** `compound-engineering@compound-engineering-plugin` is installed and enabled
- **THEN** the summary shows it as ready

### Requirement: Safe to repeat
Running the installer again SHALL change nothing that is already in place and SHALL report it as ready.

#### Scenario: Second run
- **WHEN** the installer runs on a prepared machine
- **THEN** it installs nothing and reports every item as ready

### Requirement: Claude Code settings untouched
The installer SHALL NOT edit Claude Code settings files. It SHALL register the plugin only through `claude plugin marketplace add` and `claude plugin install`, with the user's consent, and leave permission rules and MCP servers to the user.

#### Scenario: Plugin installed
- **WHEN** the installer installs the Bobbin plugin
- **THEN** it runs only the two `claude plugin` commands and writes no `settings.json` itself
