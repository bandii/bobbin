## ADDED Requirements

### Requirement: Permission reminder for skills in notes
When setup shows the permission rules, it SHALL tell the human to add one `Skill(<name>)` rule for each skill that the `notes` in `bobbin.yaml` name. It SHALL say that setup does not find these names itself. Setup SHALL NOT write the rules.

#### Scenario: Note names a skill
- **WHEN** `notes.worker` names the skill `my-plugin:debug` and setup shows the permission rules
- **THEN** setup says to add a `Skill(<name>)` rule for skills named in notes, and no settings file changes
