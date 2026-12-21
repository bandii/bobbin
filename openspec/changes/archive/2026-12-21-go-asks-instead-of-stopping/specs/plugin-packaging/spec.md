# Spec Delta

## MODIFIED Requirements

### Requirement: Epic script
The plugin SHALL contain an epic script that the conductor calls for the exact git and `tasks.md` steps of a run: start, ready stories, prepare, integrate, merge, discard and committing an edited plan. `/bobbin:go` SHALL call it for the cleanup of a finished change. It SHALL take change and story IDs, and a commit message for integrate and for committing a plan, never paths. It SHALL print one result, exit, and keep no state between calls. It is an internal plugin script, like the tier script.

#### Scenario: Epic script on a fresh machine
- **WHEN** the epic script is started on a machine that has Node.js but has never run `npm install` for the plugin
- **THEN** it starts without a missing-module error

#### Scenario: Bad arguments
- **WHEN** the epic script is called with an unknown subcommand or a story ID that is not a story of the change
- **THEN** it prints a result with an error, changes nothing, and exits with the error code

#### Scenario: Message passed
- **WHEN** the conductor runs `epic.js integrate add-upload.parser --change add-upload --message "feat(add-upload): parse upload headers"`
- **THEN** the story commit has that subject and the `Story: add-upload.parser` trailer

#### Scenario: Empty message
- **WHEN** `--message` is given with an empty or blank text
- **THEN** the script prints a result with an error, changes nothing, and exits with the error code

#### Scenario: Cleanup dry run
- **WHEN** `/bobbin:go` runs `epic.js cleanup add-upload --dry-run`
- **THEN** the script prints what it would remove and the merge state of `bobbin/add-upload`, and changes nothing
