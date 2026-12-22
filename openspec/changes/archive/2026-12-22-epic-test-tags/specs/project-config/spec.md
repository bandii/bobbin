## MODIFIED Requirements

### Requirement: Three verification tiers
Each component SHALL be able to define `story` steps and `component` steps, and the config SHALL define `full` steps for the epic branch. `story` steps SHALL accept the placeholders `{change}` (the change name), `{change_safe}` (the change name with every non-alphanumeric character replaced by `_`), `{id}` (the story ID) and `{id_safe}` (the story ID in the same safe form).

#### Scenario: Placeholder substitution
- **WHEN** a story step contains `{change}` and the story ID is `add-upload.parser`
- **THEN** the argument is run with `add-upload`, and `{change_safe}` becomes `add_upload`

#### Scenario: Story ID placeholders still work
- **WHEN** a story step contains `{id}` and the story ID is `add-upload.parser`
- **THEN** the argument is run with `add-upload.parser`, and `{id_safe}` becomes `add_upload_parser`

#### Scenario: Single-story change
- **WHEN** a story step contains `{change}` and the story ID is the change name `fix-login`
- **THEN** the argument is run with `fix-login`

#### Scenario: Unknown placeholder
- **WHEN** a step contains a placeholder other than `{change}`, `{change_safe}`, `{id}` or `{id_safe}`
- **THEN** validation fails and names the placeholder
