# Spec Delta

## ADDED Requirements

### Requirement: Separate OpenCode export
The repository SHALL hold the OpenCode version of Bobbin as an npm package in `export/opencode/`, outside `plugin/`. Everything specific to OpenCode SHALL live there, except the validation of shared settings. The Claude plugin in `plugin/` SHALL stay the baseline: it SHALL NOT refer to `export/`, and it SHALL NOT contain an npm manifest, the OpenCode SDK or an OpenCode entrypoint.

#### Scenario: Claude plugin stays free of the export
- **WHEN** the files of `plugin/` are checked
- **THEN** there is no `package.json`, no `node_modules`, no import of the OpenCode SDK and no path into `export/`

#### Scenario: Only the Claude plugin installed
- **WHEN** a user installs Bobbin from the Claude marketplace
- **THEN** the installed folder holds no OpenCode adapter or prompt, and Bobbin works without an npm install

### Requirement: Shared code is copied when packing
Packing the export SHALL copy the shared scripts, libraries and version file from `plugin/` into the package without changes. The copy SHALL replace an earlier copy completely, and git SHALL ignore it. Nobody SHALL edit the copy; a fix to shared code goes into `plugin/`. Claude's hooks, commands, skills and agent prompt SHALL NOT be copied, because their tool names and behavior are specific to Claude Code.

#### Scenario: Shared code changed
- **WHEN** a file in `plugin/lib/` changes and the export is packed again
- **THEN** the package holds the new content of that file

#### Scenario: Shared file removed
- **WHEN** a file is removed from `plugin/lib/` and the export is packed again
- **THEN** the package does not hold that file

#### Scenario: Copy is not committed
- **WHEN** a developer packs the export in a clean clone
- **THEN** `git status` shows no change

#### Scenario: Plugin folder missing
- **WHEN** the export is packed and `plugin/` cannot be found
- **THEN** packing fails with a message that names the missing folder, and no package is made

### Requirement: Self-contained OpenCode package
The packed OpenCode package SHALL run without the Bobbin repository or an installed Claude plugin. It SHALL NOT load a file outside its own folder and declared dependencies. It SHALL hold the MIT license, the licenses of bundled code and no `node_modules` folder.

#### Scenario: Install in OpenCode
- **WHEN** a user installs the packed package with `opencode plugin add`
- **THEN** OpenCode loads the native server part and the inventory required by `opencode-host`

#### Scenario: Package used without the repository
- **WHEN** the package is unpacked in a folder that has no `plugin/` folder beside or above it
- **THEN** its adapter libraries and shared scripts start without a missing-module error

#### Scenario: Package contents checked
- **WHEN** the contents of the packed package are listed
- **THEN** they include the entrypoint, the adapter, the OpenCode prompts, the shared code, both version files and `LICENSE`, but no Claude hook or manifest and no `node_modules`

### Requirement: Export version follows the plugin
The OpenCode package SHALL have the same version as the Claude plugin manifest. The Claude manifest SHALL be the source of that version.

#### Scenario: Versions differ
- **WHEN** the plugin manifest says `0.2.0` and the export's `package.json` says `0.1.2`
- **THEN** a test fails, and packing stops with both versions

### Requirement: OpenCode SDK is the only npm dependency
The export SHALL use the official `@opencode/plugin` SDK at the tested version. No other direct npm dependency SHALL be added. The SDK SHALL be installed by the OpenCode package manager or by a developer, never by a Claude hook or a Bobbin script.

#### Scenario: OpenCode package starts with dependencies
- **WHEN** OpenCode installs the package and its declared dependencies
- **THEN** the native server part loads with the tested SDK API

#### Scenario: Dependency review
- **WHEN** the OpenCode SDK version is added or changed
- **THEN** its data collection and license are recorded in the third-party table before the change is released

### Requirement: Tested OpenCode versions
The export SHALL ship its own `tested-versions.json` that names the OpenCode V2 version and the SDK version it was tested with. The OpenSpec and Node.js versions SHALL come from the copied version file of the Claude plugin.

#### Scenario: Versions are readable
- **WHEN** the installer or OpenCode setup reads the version files
- **THEN** it obtains `opencode` and `opencodePlugin` from the export's file, and `openspec` and `node` from the plugin's file

#### Scenario: Claude setup without OpenCode
- **WHEN** a user runs setup in Claude Code
- **THEN** no OpenCode version is read, checked or installed

## MODIFIED Requirements

### Requirement: Only OpenSpec and git as companions
Bobbin SHALL depend on the selected host (Claude Code or OpenCode V2), OpenSpec, git and Node.js only. The OpenCode package SHALL also use the official OpenCode plugin SDK. Bobbin SHALL NOT require a ticket store, database or any other tool to hold state; the state of a run SHALL be the OpenSpec change files and git.

#### Scenario: No extra tool
- **WHEN** a repo has Claude Code, OpenSpec, git and Node.js
- **THEN** every Bobbin command can run without installing anything else

#### Scenario: No extra tool in OpenCode
- **WHEN** a repo has OpenCode V2, the installed Bobbin package, OpenSpec, git and Node.js
- **THEN** every Bobbin command can run without a ticket store, database or Bobbin service
