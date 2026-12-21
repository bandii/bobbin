## ADDED Requirements

### Requirement: Skills allow-list
The config SHALL accept an optional top-level `skills` list. Each entry SHALL be a skill name as the `Skill` tool takes it: `<skill>` for a project or user skill, or `<plugin>:<skill>` for a plugin skill. The list SHALL apply to every worker. Without it, workers SHALL get no skills.

#### Scenario: Project skill
- **WHEN** `bobbin.yaml` sets `skills: [db-migration]`
- **THEN** every worker may call the skill `db-migration`

#### Scenario: Plugin skill
- **WHEN** `bobbin.yaml` sets `skills: [my-plugin:api-style]`
- **THEN** every worker may call `my-plugin:api-style` and no other skill of `my-plugin`

#### Scenario: No skills setting
- **WHEN** `bobbin.yaml` has no `skills` list
- **THEN** every skill call from a worker is blocked

#### Scenario: Per-component list
- **WHEN** a component sets `skills`
- **THEN** validation warns that `skills` is a top-level setting and the component's list is ignored

### Requirement: Skill entries are validated
Validation SHALL fail for a `skills` value that is not a list of non-empty text entries, and for an entry with characters outside letters, digits, `-`, `_`, `.`, `:` and `/`. An entry that starts with `/` SHALL fail with a message giving the name without the slash. An entry for a Bobbin skill (`bobbin:` followed by any name) SHALL fail, because workers never run Bobbin's own skills.

#### Scenario: Slash form
- **WHEN** `bobbin.yaml` sets `skills: [/db-migration]`
- **THEN** validation fails and suggests `db-migration`

#### Scenario: Bobbin skill
- **WHEN** `bobbin.yaml` sets `skills: [bobbin:conductor]`
- **THEN** validation fails and says that workers never run Bobbin skills

#### Scenario: Not a list
- **WHEN** `bobbin.yaml` sets `skills: db-migration`
- **THEN** validation fails and shows the list form
