## MODIFIED Requirements

### Requirement: Notes as text or pointer
`notes` and `test_tagging` SHALL each be either a text value or a pointer `{ file: <path> }`, at the top level and per component. Top-level `notes` SHALL also accept a map of roles (see "Notes per role"). They SHALL be given to agents as guidance and SHALL NOT be interpreted by hooks.

#### Scenario: Pointer to a missing file
- **WHEN** a `notes` pointer names a file that does not exist
- **THEN** validation fails and names the file

#### Scenario: Inline text
- **WHEN** `notes` is a block of text
- **THEN** the text is passed to workers unchanged

### Requirement: Skills lists
The config SHALL accept an optional top-level `skills` map with two optional lists: `worker` and `planning`. Each entry SHALL be a skill name as the `Skill` tool takes it: `<skill>`, or `<plugin>:<skill>` for a plugin skill. A `worker` list SHALL limit every worker to the listed skills. Without it, workers MAY call any skill except `bobbin:` skills. A `planning` list SHALL limit the planning step to the listed skills.

#### Scenario: Project skill for workers
- **WHEN** `bobbin.yaml` sets `skills: { worker: [db-migration] }`
- **THEN** every worker may call the skill `db-migration` and no other skill

#### Scenario: Plugin skill for workers
- **WHEN** `bobbin.yaml` sets `skills: { worker: [my-plugin:api-style] }`
- **THEN** every worker may call `my-plugin:api-style` and no other skill of `my-plugin`

#### Scenario: Planning skill
- **WHEN** `bobbin.yaml` sets `skills: { planning: [compound-engineering:ce-doc-review] }`
- **THEN** the planning step may call `compound-engineering:ce-doc-review`, and workers have no skill limit

#### Scenario: No skills setting
- **WHEN** `bobbin.yaml` has no `skills` map
- **THEN** a worker may call any skill except `bobbin:` skills

#### Scenario: Empty worker list
- **WHEN** `bobbin.yaml` sets `skills: { worker: [] }`
- **THEN** every skill call from a worker is blocked

#### Scenario: Per-component list
- **WHEN** a component sets `skills`
- **THEN** validation warns that `skills` is a top-level setting and the component's value is ignored

## ADDED Requirements

### Requirement: Notes per role
Top-level `notes` SHALL accept a map with the optional roles `overall`, `worker` and `conductor`. Each role SHALL be text or a pointer `{ file: <path> }`. Text or a pointer directly under `notes` SHALL mean `overall`. The text MAY name skills and files, and Bobbin SHALL pass it on without parsing it.

#### Scenario: Three roles
- **WHEN** `notes` sets `overall` and `worker` to text and `conductor` to `{ file: docs/prompts/conductor.md }`, and the file exists
- **THEN** validation passes and each role keeps its own note

#### Scenario: Short form
- **WHEN** `bobbin.yaml` sets `notes: { file: docs/agents.md }`
- **THEN** the file is the `overall` note

#### Scenario: Missing prompt file
- **WHEN** `notes.conductor` points to a file that does not exist
- **THEN** validation fails and names `notes.conductor` and the file

### Requirement: Notes roles are validated
Validation SHALL fail for an unknown role, for `file` next to a role, for an empty map, and for roles in a component's `notes`. The message SHALL say which form is valid.

#### Scenario: Unknown role
- **WHEN** `bobbin.yaml` sets `notes: { planner: "x" }`
- **THEN** validation fails and names `overall`, `worker` and `conductor`

#### Scenario: Pointer mixed with a role
- **WHEN** `notes` holds both `file` and `worker`
- **THEN** validation fails and says to put `file` under a role

#### Scenario: Roles in a component
- **WHEN** component `core` sets `notes: { worker: "x" }`
- **THEN** validation fails, names `core`, and says that roles work only at the top level

### Requirement: Empty worker list is explicit
Validation SHALL fail when `skills` holds the key `worker` without a value. The message SHALL say to write `[]` for no skills, or to remove the key for no limit.

#### Scenario: All entries commented out
- **WHEN** `skills.worker` is present and every entry under it is a comment
- **THEN** validation fails, and the limit is not removed silently
