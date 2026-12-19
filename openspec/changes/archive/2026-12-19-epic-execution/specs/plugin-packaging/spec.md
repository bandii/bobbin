## ADDED Requirements

### Requirement: Epic script
The plugin SHALL contain an epic script that the conductor calls for the exact git and `tasks.md` steps of a run: start, ready stories, prepare, integrate, merge, discard and committing an edited plan. It SHALL take change and story IDs only, never paths, print one result, exit, and keep no state between calls. It is an internal plugin script, like the tier script.

#### Scenario: Epic script on a fresh machine
- **WHEN** the epic script is started on a machine that has Node.js but has never run `npm install` for the plugin
- **THEN** it starts without a missing-module error

#### Scenario: Bad arguments
- **WHEN** the epic script is called with an unknown subcommand or a story ID that is not a story of the change
- **THEN** it prints a result with an error, changes nothing, and exits with the error code
