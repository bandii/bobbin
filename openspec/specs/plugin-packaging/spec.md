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
The plugin SHALL contain the commands `/bobbin:setup`, `/bobbin:go`, `/bobbin:run` and `/bobbin:report`, the skills `bobbin-scan`, planning (used by the run) and conductor, the agent `bobbin-worker`, and hook registrations for `verify-gate`, `worker-guard` and `archive-gate`. It SHALL NOT contain its own CLI, runner, daemon or server. It SHALL live in `plugin/`, separate from the installer (`install/`) and from the OpenSpec files used to develop Bobbin.

#### Scenario: Parts are discoverable
- **WHEN** the plugin is loaded in a session
- **THEN** each command is listed under the `bobbin:` namespace and the agent is available as `bobbin:bobbin-worker`

### Requirement: Only OpenSpec and git as companions
Bobbin SHALL depend on the selected host (Claude Code or OpenCode V2), OpenSpec, git and Node.js only. The OpenCode package SHALL also use the official OpenCode plugin SDK. Bobbin SHALL NOT require a ticket store, database or any other tool to hold state; the state of a run SHALL be the OpenSpec change files and git.

#### Scenario: No extra tool
- **WHEN** a repo has Claude Code, OpenSpec, git and Node.js
- **THEN** every Bobbin command can run without installing anything else

#### Scenario: No extra tool in OpenCode
- **WHEN** a repo has OpenCode V2, the installed Bobbin package, OpenSpec, git and Node.js
- **THEN** every Bobbin command can run without a ticket store, database or Bobbin service

### Requirement: Git-ignored working folder
Bobbin SHALL keep everything it writes outside the OpenSpec change files and git history in `.bobbin/` in the repository root: story worktrees under `.bobbin/worktrees/`, epic worktrees under `.bobbin/epics/`, the verify gate's retry counters under `.bobbin/gate/`, the planning step's copy of `tasks.md` under `.bobbin/planning/`, the scan's scratch file under `.bobbin/scan/`, parked lessons under `.bobbin/lessons/`, and the full-run lock `.bobbin/full.lock`. Whatever first creates the folder SHALL also create `.bobbin/.gitignore` containing `*`, so git ignores the folder without changes to the user's `.gitignore`. Nothing in `.bobbin/` SHALL be needed to understand the state of a run; deleting it outside a run SHALL lose only scratch data and parked lessons that the human has not answered.

#### Scenario: Folder ignored
- **WHEN** Bobbin creates `.bobbin/` in a repo
- **THEN** `.bobbin/.gitignore` contains `*` and `git status` shows nothing under `.bobbin/`

#### Scenario: Folder deleted between runs
- **WHEN** the user deletes `.bobbin/` while no run is active
- **THEN** the next `/bobbin:run` recreates it and continues from `tasks.md` and git

### Requirement: Node-only hook scripts
Hook scripts and other plugin scripts SHALL be Node.js scripts started through `${CLAUDE_PLUGIN_ROOT}` or the plugin's absolute path. The plugin SHALL NOT contain `.sh` or `.ps1` files, and its scripts SHALL NOT require any npm install at runtime.

#### Scenario: No shell scripts
- **WHEN** the plugin folder is scanned for `.sh` and `.ps1` files
- **THEN** none are found

#### Scenario: Runs on a fresh machine
- **WHEN** a hook script runs on a machine that has Node.js but has never run `npm install` for the plugin
- **THEN** the script starts and reads its input without a missing-module error

#### Scenario: Tier script on a fresh machine
- **WHEN** the tier script is started on a machine that has Node.js but has never run `npm install` for the plugin
- **THEN** it starts without a missing-module error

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
The plugin SHALL hold one list of the Claude Code model aliases Bobbin accepts, ordered from weakest to strongest: `haiku`, `sonnet`, `opus`, `fable`. The list SHALL hold no model versions and no prices. The config validator, the conductor and the report SHALL all use this list.

#### Scenario: Order used
- **WHEN** the conductor must pick the stronger of `haiku` and `sonnet`
- **THEN** it picks `sonnet`, the one listed later

#### Scenario: New version of a known model
- **WHEN** Claude Code starts to use a newer version for the alias `opus`
- **THEN** a `bobbin.yaml` with `worker: opus` stays valid, and the plugin needs no change

### Requirement: Tested versions
The plugin SHALL ship a `tested-versions.json` that names the OpenSpec version it was tested with and the minimum Node.js version, for use by the installer and setup.

#### Scenario: Versions are readable
- **WHEN** the installer or `/bobbin:setup` reads `tested-versions.json`
- **THEN** it obtains one version string for `openspec` and a minimum version for `node`

### Requirement: Internal plugin scripts
The plugin SHALL contain a tier script that the conductor calls to land a story and to run tier 3. It and any other plugin script that is not a hook SHALL be started only by the plugin's own skills and commands, SHALL run once and exit, and SHALL keep no state between calls, except the planning step's copy of `tasks.md` and the parked lessons in `.bobbin/`. Such scripts are helpers of the conductor, not the CLI or runner the part inventory rules out.

#### Scenario: Tier script is internal
- **WHEN** the tier script finishes a tier 3 run
- **THEN** it has printed its result and exited, and no Bobbin process is left running

### Requirement: Stories script
The plugin SHALL contain a stories script that the planning step and the conductor call to check a change's stories. It SHALL report the problems of the story validator, the stories it found, the change folder's uncommitted files and, when a planning copy exists, the kept-lines result. Its check SHALL change no file.

#### Scenario: Stories check result
- **WHEN** the stories script checks a change whose `tasks.md` has a group without `Paths`
- **THEN** it prints one result naming that group, exits with a failure code, and changes no file

#### Scenario: Uncommitted change folder reported
- **WHEN** the stories script checks a change whose `tasks.md` has uncommitted edits
- **THEN** its result lists `tasks.md` as uncommitted

### Requirement: Epic script
The plugin SHALL contain an epic script that the conductor calls for the exact git and `tasks.md` steps of a run: start, ready stories, prepare, discard, committing an edited plan and parking lessons. It SHALL also offer integrate and merge as single steps; in a run, the landing call of the tier script does these two. `/bobbin:go` SHALL call it for parked lessons and for the cleanup of a finished change. It SHALL take change and story IDs, a commit message for integrate and for committing a plan, and the text and topic of a lesson, never paths. It SHALL print one result and exit.

#### Scenario: Epic script on a fresh machine
- **WHEN** the epic script is started on a machine that has Node.js but has never run `npm install` for the plugin
- **THEN** it starts without a missing-module error

#### Scenario: Bad arguments
- **WHEN** the epic script is called with an unknown subcommand or a story ID that is not a story of the change
- **THEN** it prints a result with an error, changes nothing, and exits with the error code

#### Scenario: Message passed
- **WHEN** someone runs `epic.js integrate add-upload.parser --change add-upload --message "feat(add-upload): parse upload headers"`
- **THEN** the story commit has that subject and the `Story: add-upload.parser` trailer

#### Scenario: Empty message
- **WHEN** `--message` is given with an empty or blank text
- **THEN** the script prints a result with an error, changes nothing, and exits with the error code

#### Scenario: Cleanup dry run
- **WHEN** `/bobbin:go` runs `epic.js cleanup add-upload --dry-run`
- **THEN** the script prints what it would remove and the merge state of `bobbin/add-upload`, and changes nothing

### Requirement: Scan script
The plugin SHALL contain a scan script that `bobbin-scan` calls. It SHALL detect projects and propose components, run one proposed story step with a sample story ID, and validate config text without writing it. Each call SHALL print one result and exit. Only the sample run SHALL start other programs. The script itself SHALL write no file except `.bobbin/.gitignore`; files the started test command writes belong to that command.

#### Scenario: Detection changes nothing
- **WHEN** the scan script detects the projects of a repository
- **THEN** it prints one result with the proposed components and the open questions, and `git status` is the same as before

#### Scenario: Sample run result
- **WHEN** the scan script runs a story step that matches no test with a sample story ID
- **THEN** its result has the runner's exit code and the end of its output, and the script exits with success

#### Scenario: Proposal validated from a scratch file
- **WHEN** the scan script validates a scratch file inside `.bobbin/` whose YAML leaves a tracked file in no component
- **THEN** it prints the validator's error for that file, exits with a failure code, and `bobbin.yaml` is not created or changed

### Requirement: Go script
The plugin SHALL contain a go script that `/bobbin:go` calls to find the next step of a change. It SHALL take a change name, or no argument to list the active changes. It SHALL read OpenSpec folders, `tasks.md` and git, print one result and exit. It SHALL change no file and keep no state. It SHALL take change names only, never paths or free text.

#### Scenario: Next step of a proposed change
- **WHEN** the go script reads a change whose `tasks.md` has valid stories and whose folder is not committed
- **THEN** it prints one result with the step `commit` and the uncommitted files, and `git status` is the same as before

#### Scenario: Unknown and archived names
- **WHEN** the go script is called with a name that is not an active change
- **THEN** its result says whether the name is an archived change or unknown, and it exits with success

#### Scenario: No argument
- **WHEN** the go script is called with no argument and two changes are active
- **THEN** it prints one result that lists both changes with the next step of each

#### Scenario: Bad arguments
- **WHEN** the go script is called with a name that is not a valid change name, or with an unknown option
- **THEN** it prints a result with an error, changes nothing, and exits with the error code

### Requirement: Setup script
The plugin SHALL contain a setup script that `/bobbin:setup` calls. Its check SHALL read the machine prerequisites, OpenSpec, the story and lessons rules, `.bobbin/`, `bobbin.yaml`, permission rules and MCP servers, print one result and exit. The check SHALL change no file. Only a separate call SHALL write, and it SHALL write only `.bobbin/.gitignore`. The script SHALL take server names only, never paths or free text.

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

### Requirement: Free license
Bobbin SHALL be free for everyone to use, change and share under the MIT license. The repository root and the plugin folder SHALL each hold a `LICENSE` file with the same MIT text, because a marketplace install copies only the plugin folder. The plugin manifest SHALL name the same license.

#### Scenario: Marketplace install
- **WHEN** a user installs the plugin from a marketplace
- **THEN** the installed folder holds the `LICENSE` file, and `plugin.json` says `MIT`

#### Scenario: Bundled code
- **WHEN** the plugin ships code from another project, such as js-yaml
- **THEN** the license file of that project stays next to the code

### Requirement: Landing call in the tier script
The tier script SHALL also offer a landing call that runs integrate, tier 2, merge and tier 3 of one story. It SHALL take the story ID, the change and a commit message, never paths. Like the other internal scripts, it SHALL print one result and exit.

#### Scenario: Landing call takes a message
- **WHEN** the conductor runs `tier.js land add-upload.parser --change add-upload --message "feat(add-upload): parse upload headers"` and every step passes
- **THEN** the story commit on the epic branch has that subject and the `Story: add-upload.parser` trailer, and the script has exited

#### Scenario: Landing call with bad arguments
- **WHEN** the landing call has no `--message`, a blank message or no `--change`
- **THEN** the script prints a result with an error, changes nothing, and exits with code 2

### Requirement: Privacy and safety file
The repository SHALL hold `docs/privacy-and-safety.md`. It SHALL say what Bobbin reads, writes, runs and blocks, and what leaves the user's machine. It SHALL name each hook and what the hook sees. The README SHALL link to it before the install commands.

#### Scenario: User checks before the install
- **WHEN** a user reads the README from the top
- **THEN** the link to the privacy and safety file comes before the first install command

#### Scenario: Report reads sessions
- **WHEN** a user reads the file
- **THEN** it says that `/bobbin:report` reads the saved Claude Code sessions of the project, which data it takes from them, and that Bobbin's script sends nothing, while the printed report is part of the Claude Code session

#### Scenario: New hook
- **WHEN** a hook is added to the plugin and the file does not name it
- **THEN** a test fails

### Requirement: No network access from plugin code
The code in the plugin SHALL NOT open a network connection. The privacy and safety file SHALL name the programs that Bobbin starts and that can use the network by themselves, such as `npm`, `openspec` and the test commands of the user.

#### Scenario: Network module added
- **WHEN** a script, hook or library file of the plugin loads a network module of Node.js or calls `fetch`
- **THEN** a test fails

### Requirement: Third-party tools are checked
Before Bobbin uses, bundles or installs a third-party tool, that tool SHALL be checked for the data it collects and for its license, and the result SHALL stand in the third-party table of `docs/design.md`. A tool that collects data SHALL have its switch named there, and SHALL be switched off where Bobbin can do so. A tool bundled into `plugin/` SHALL have a license that allows us to ship it under MIT, and its license text SHALL stand next to the file. A tool the user installs and runs as a separate program SHALL be free to use without constraints; a copyleft license passes, because it limits redistribution and not use. A tool with a source-available or field-of-use limited license SHALL NOT go in without a decision from the human. The plugin SHALL keep no npm dependencies.

#### Scenario: New tool is proposed
- **WHEN** a change would make Bobbin use, bundle or install a third-party tool
- **THEN** the change adds a row to the table with the data the tool collects, how that is switched off, and the license

#### Scenario: License is not free
- **WHEN** a proposed tool would be bundled into `plugin/` under a license that does not allow MIT redistribution, or run as a program under a source-available or field-of-use limited license
- **THEN** the human decides, and an agent does not add it

### Requirement: Help for users
The README SHALL show at least three example prompts and say where to get support and where to report a security problem. The quick start SHALL have a troubleshooting section.

#### Scenario: User needs help
- **WHEN** a user has a problem with Bobbin
- **THEN** the README leads to the troubleshooting section and to the issue page

### Requirement: Listing links
The plugin manifest SHALL hold a display name and links to the home page, repository, documentation, support page and privacy and safety file. A link to a file of this repository SHALL point to a file that exists. The manifests SHALL NOT hold an email address.

#### Scenario: File renamed
- **WHEN** `docs/privacy-and-safety.md` is renamed and the manifest still has the old link
- **THEN** a test fails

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

### Requirement: Hooks module is optional
The plugin SHALL contain at most one hooks module, `hooks/compact.js`, for the compaction of the session. No guard SHALL depend on it: `verify-gate`, `worker-guard` and `archive-gate` SHALL stay command hooks. On a Claude Code that does not support or allow hooks modules, every other part of the plugin SHALL work as before. The module SHALL NOT read or write files, start programs or use the network.

#### Scenario: Module not loaded
- **WHEN** Claude Code 2.1.280, or an organization policy, does not load the hooks module
- **THEN** the three guards still run, and every Bobbin command works

#### Scenario: Module and guards together
- **WHEN** a Claude Code that supports hooks modules loads the plugin
- **THEN** the module and the three command hooks are active in the same session
