# Spec Delta

## ADDED Requirements

### Requirement: Lessons rule for OpenSpec tasks
Setup SHALL check whether `openspec/config.yaml` has the lessons rule, which tells OpenSpec's own skills to read `openspec/lessons.md` when it exists. When the rule is missing, setup SHALL show it and, after approval, add it under `rules.tasks` after the story rules. It SHALL keep the file's other content.

#### Scenario: Lessons rule added
- **WHEN** the story rule is present, the lessons rule is missing, and the user approves
- **THEN** `openspec/config.yaml` holds the lessons rule after the story rules, and its other content is unchanged

#### Scenario: Lessons rule declined
- **WHEN** the user declines the lessons rule
- **THEN** setup says that OpenSpec's skills will not read the memo, while the planning step still does, and continues
