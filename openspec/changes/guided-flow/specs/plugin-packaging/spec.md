## ADDED Requirements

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
