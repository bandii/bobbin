# Spec Delta

## MODIFIED Requirements

### Requirement: Story rule for OpenSpec tasks
After approval, setup SHALL add a `tasks` rule to `openspec/config.yaml` that tells OpenSpec's own skills to write each `##` group of `tasks.md` in the Bobbin story format, so new changes come out ready for `/bobbin:run`. The rule SHALL forbid `##` groups that are not stories, such as `## Workflow follow-up`, and SHALL send such notes to `design.md`. It SHALL keep the file's other content.

#### Scenario: Rule added
- **WHEN** the user approves the rule
- **THEN** `openspec/config.yaml` contains it and its existing context and rules are unchanged

#### Scenario: Rule declined
- **WHEN** the user declines
- **THEN** setup states that `/bobbin:run` will offer to add the story format to each change, and continues

#### Scenario: Follow-up notes
- **WHEN** the rule is in place and OpenSpec writes a change that needs a step after the archive
- **THEN** the rule tells it to write that step in `design.md` and to add no `## Workflow follow-up` group to `tasks.md`
