# Spec Delta

## ADDED Requirements

### Requirement: Landing call in the tier script
The tier script SHALL also offer a landing call that runs integrate, tier 2, merge and tier 3 of one story. It SHALL take the story ID, the change and a commit message, never paths. Like the other internal scripts, it SHALL print one result and exit.

#### Scenario: Landing call takes a message
- **WHEN** the conductor runs `tier.js land add-upload.parser --change add-upload --message "feat(add-upload): parse upload headers"` and every step passes
- **THEN** the story commit on the epic branch has that subject and the `Story: add-upload.parser` trailer, and the script has exited

#### Scenario: Landing call with bad arguments
- **WHEN** the landing call has no `--message`, a blank message or no `--change`
- **THEN** the script prints a result with an error, changes nothing, and exits with code 2
