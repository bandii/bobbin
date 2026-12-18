## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Internal plugin scripts
The plugin SHALL contain a tier script that the conductor calls for tiers 2 and 3. It and any other plugin script that is not a hook SHALL be started only by the plugin's own skills, SHALL run once and exit, and SHALL keep no state between calls. Such scripts are helpers of the conductor, not the CLI or runner the part inventory rules out.

#### Scenario: Tier script is internal
- **WHEN** the tier script finishes a tier 3 run
- **THEN** it has printed its result and exited, and no Bobbin process is left running
