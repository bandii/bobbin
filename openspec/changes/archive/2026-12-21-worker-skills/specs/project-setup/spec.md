## ADDED Requirements

### Requirement: Skill permission rules shown
Among the allow rules it shows, setup SHALL include one `Skill(<name>)` rule for each entry of `skills.worker` and `skills.planning` in `bobbin.yaml` (see project-config), each rule once. As for every other rule, setup SHALL NOT write it into Claude Code settings.

#### Scenario: Skill rules
- **WHEN** `bobbin.yaml` sets `skills: { worker: [db-migration, my-plugin:api-style], planning: [my-plugin:api-style, doc-review] }`
- **THEN** the shown rules include `Skill(db-migration)`, `Skill(my-plugin:api-style)` and `Skill(doc-review)`, each once, and no settings file changes

#### Scenario: No skills
- **WHEN** `bobbin.yaml` has no `skills` map
- **THEN** no shown rule starts with `Skill(`
