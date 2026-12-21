## MODIFIED Requirements

### Requirement: Skill calls limited to the allow-list
When the main checkout's `bobbin.yaml` sets a `skills.worker` list (see project-config), the guard SHALL allow a worker's `Skill` call only when the skill name matches an entry exactly. It SHALL block every other call with a reason that names the skill, lists the allowed entries, and tells the worker to finish with `RESULT: blocked` if it needs the skill. Without the list, the guard SHALL allow every named skill except `bobbin:` skills.

#### Scenario: Allowed skill
- **WHEN** `skills.worker` is `[db-migration]` and a worker calls the skill `db-migration`
- **THEN** the call is allowed

#### Scenario: Skill not listed
- **WHEN** `skills.worker` is `[db-migration]` and a worker calls the skill `ce-commit`
- **THEN** the call is blocked and the reason lists `db-migration`

#### Scenario: No list
- **WHEN** `bobbin.yaml` has no `skills.worker` list and a worker calls the skill `db-migration`
- **THEN** the call is allowed

#### Scenario: Empty list
- **WHEN** `skills.worker` is `[]` and a worker calls any skill
- **THEN** the call is blocked and the reason says that `bobbin.yaml` allows no skills for workers

#### Scenario: Call without a skill name
- **WHEN** a worker's `Skill` call has no skill name
- **THEN** the call is blocked, with or without a list

### Requirement: Declared limits for skills
The documentation SHALL say that workers may call any skill except `bobbin:` skills unless `skills.worker` is set, and that the guard does not check what a skill does. It SHALL say that a skill's own subagent is not the Bobbin worker, so the guard does not check that subagent's calls. It SHALL say this gap is accepted and that the boundary is the conductor's diff check.

#### Scenario: Documentation
- **WHEN** a user reads the plugin README
- **THEN** it lists the skill gaps next to the git and MCP gaps, says why they are accepted, and shows how to set the limit
