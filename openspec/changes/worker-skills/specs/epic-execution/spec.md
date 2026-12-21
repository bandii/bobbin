## ADDED Requirements

### Requirement: Skills in worker instructions
The conductor SHALL list the entries of the top-level `skills` list (see project-config) in every worker's instructions, or say that the worker may use no skills, so a worker does not try skills the guard will block. The escalator and the fixer get the same list.

#### Scenario: Skills passed
- **WHEN** `bobbin.yaml` sets `skills: [db-migration, my-plugin:api-style]`
- **THEN** each worker's instructions name `db-migration` and `my-plugin:api-style` as the only skills it may use

#### Scenario: No skills
- **WHEN** `bobbin.yaml` has no `skills` list
- **THEN** each worker's instructions say it may use no skills
