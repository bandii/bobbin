## ADDED Requirements

### Requirement: Skills in worker instructions
The conductor SHALL list the entries of the `skills.worker` list (see project-config) in every worker's instructions, or say that the worker may use no skills, so a worker does not try skills the guard will block. The escalator and the fixer get the same list. The `skills.planning` list SHALL NOT appear in worker instructions.

#### Scenario: Skills passed
- **WHEN** `bobbin.yaml` sets `skills: { worker: [db-migration, my-plugin:api-style] }`
- **THEN** each worker's instructions name `db-migration` and `my-plugin:api-style` as the only skills it may use

#### Scenario: No worker skills
- **WHEN** `bobbin.yaml` has no `skills.worker` list, even when it has a `skills.planning` list
- **THEN** each worker's instructions say it may use no skills
