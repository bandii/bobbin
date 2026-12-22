## MODIFIED Requirements

### Requirement: Story format in tasks.md
Each `##` group of a change's `tasks.md` SHALL be one story. Directly under the group heading, a story SHALL have a `Story: <key>` line and a `Paths: <glob>, <glob>` line, and MAY have a `Depends: <key>, <key>` line and an `Acceptance: <text>` line. The group's checkbox lines are the story's work. The key SHALL use lowercase letters, digits and hyphens and be unique within the change. The story ID SHALL be `<change>.<key>`. When `tasks.md` has exactly one group, the `Story` line MAY be left out; the story ID is then the change name.

#### Scenario: Valid story
- **WHEN** change `add-upload` has a group `## 2. Parser` with `Story: parser` and `Paths: src/Upload/**`
- **THEN** the group is story `add-upload.parser` with those allowed paths, and its tests are tagged with `add-upload`

#### Scenario: Single-story change
- **WHEN** change `fix-login` has exactly one `##` group with a `Paths` line and no `Story` line
- **THEN** the group is story `fix-login`, and its tests are tagged with `fix-login`

#### Scenario: OpenSpec still reads it
- **WHEN** OpenSpec lists the change's tasks
- **THEN** it counts the checkbox lines as usual and ignores the story lines
