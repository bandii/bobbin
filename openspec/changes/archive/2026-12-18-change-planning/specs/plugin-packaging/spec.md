# Spec Delta

## MODIFIED Requirements

### Requirement: Internal plugin scripts
The plugin SHALL contain a tier script that the conductor calls for tiers 2 and 3. It and any other plugin script that is not a hook SHALL be started only by the plugin's own skills, SHALL run once and exit, and SHALL keep no state between calls, except the planning step's copy of `tasks.md` in `.bobbin/`. Such scripts are helpers of the conductor, not the CLI or runner the part inventory rules out.

#### Scenario: Tier script is internal
- **WHEN** the tier script finishes a tier 3 run
- **THEN** it has printed its result and exited, and no Bobbin process is left running

## ADDED Requirements

### Requirement: Stories script
The plugin SHALL contain a stories script that the planning step and the conductor call to check a change's stories. It SHALL report the problems of the story validator, the stories it found, the change folder's uncommitted files and, when a planning copy exists, the kept-lines result. Its check SHALL change no file.

#### Scenario: Stories check result
- **WHEN** the stories script checks a change whose `tasks.md` has a group without `Paths`
- **THEN** it prints one result naming that group, exits with a failure code, and changes no file

#### Scenario: Uncommitted change folder reported
- **WHEN** the stories script checks a change whose `tasks.md` has uncommitted edits
- **THEN** its result lists `tasks.md` as uncommitted
