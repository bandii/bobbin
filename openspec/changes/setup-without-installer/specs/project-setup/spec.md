# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Machine check, not machine install`
- TO: `### Requirement: Machine check with consent to install OpenSpec`

## MODIFIED Requirements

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

### Requirement: Bobbin updates are Claude Code's job
Setup SHALL NOT check for newer Bobbin versions or update the plugin. It SHALL tell the user that Claude Code updates plugins, and that the user can turn on auto-update in `/plugin` for the marketplace Bobbin came from, or run `claude plugin update bobbin@<marketplace>`. It SHALL NOT assume the name of that marketplace.

#### Scenario: Pointer shown
- **WHEN** setup runs
- **THEN** its summary has one line with the auto-update switch and the update command, and no version lookup is made
