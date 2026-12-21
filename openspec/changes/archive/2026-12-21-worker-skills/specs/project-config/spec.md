## ADDED Requirements

### Requirement: Skills lists
The config SHALL accept an optional top-level `skills` map with two optional lists: `worker` and `planning`. Each entry SHALL be a skill name as the `Skill` tool takes it: `<skill>` for a project or user skill, or `<plugin>:<skill>` for a plugin skill. The `worker` list SHALL apply to every worker; without it, workers SHALL get no skills. The `planning` list SHALL name the skills the planning step may use; without it, the planning step uses no skills.

#### Scenario: Project skill for workers
- **WHEN** `bobbin.yaml` sets `skills: { worker: [db-migration] }`
- **THEN** every worker may call the skill `db-migration`

#### Scenario: Plugin skill for workers
- **WHEN** `bobbin.yaml` sets `skills: { worker: [my-plugin:api-style] }`
- **THEN** every worker may call `my-plugin:api-style` and no other skill of `my-plugin`

#### Scenario: Planning skill
- **WHEN** `bobbin.yaml` sets `skills: { planning: [compound-engineering:ce-doc-review] }`
- **THEN** the planning step may call `compound-engineering:ce-doc-review`, and workers get no skills

#### Scenario: No skills setting
- **WHEN** `bobbin.yaml` has no `skills` map
- **THEN** every skill call from a worker is blocked and the planning step uses no skills

#### Scenario: Per-component list
- **WHEN** a component sets `skills`
- **THEN** validation warns that `skills` is a top-level setting and the component's value is ignored

### Requirement: Skills map shape is validated
Validation SHALL fail for a `skills` value that is not a map, and for a key other than `worker` and `planning`. A plain list in place of the map SHALL fail with a message that shows the map form.

#### Scenario: Plain list
- **WHEN** `bobbin.yaml` sets `skills: [db-migration]`
- **THEN** validation fails and suggests `skills: { worker: [db-migration] }`

#### Scenario: Unknown key
- **WHEN** `bobbin.yaml` sets `skills: { conductor: [a] }`
- **THEN** validation fails and names the allowed keys `worker` and `planning`

### Requirement: Skill entries are validated
Validation SHALL fail for a list value that is not a list of non-empty text entries, and for an entry with characters outside letters, digits, `-`, `_`, `.`, `:` and `/`. An entry that starts with `/` SHALL fail with a message giving the name without the slash. An entry for a Bobbin skill (`bobbin:` followed by any name) SHALL fail in both lists, because Bobbin's own skills are never listed.

#### Scenario: Slash form
- **WHEN** `bobbin.yaml` sets `skills: { worker: [/db-migration] }`
- **THEN** validation fails and suggests `db-migration`

#### Scenario: Bobbin skill
- **WHEN** `bobbin.yaml` sets `skills: { planning: [bobbin:conductor] }`
- **THEN** validation fails and says that Bobbin skills cannot be listed

#### Scenario: List not a list
- **WHEN** `bobbin.yaml` sets `skills: { worker: db-migration }`
- **THEN** validation fails and shows the list form
