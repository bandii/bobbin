# Spec Delta

## ADDED Requirements

### Requirement: Group without work
When a `##` group has no `Story` line, no `Paths` line and no checkbox line, the validator SHALL fail with one problem for that group. The problem SHALL say that the group is not a story and that its notes belong in `design.md`. The validator SHALL NOT also report the missing `Story` and `Paths` lines of that group.

#### Scenario: Workflow follow-up section
- **WHEN** `tasks.md` has two valid stories and a group `## Workflow follow-up` with only the bullet `- Archive the change`
- **THEN** validation fails with one problem that names the group and says that it is not a story

#### Scenario: Group with checkboxes
- **WHEN** a group has a checkbox line but no `Story` and no `Paths` line
- **THEN** validation reports the missing lines, as for every other story

#### Scenario: One story and a follow-up section
- **WHEN** `tasks.md` has one group with `Paths` and no `Story` line, and a group `## Workflow follow-up` without checkboxes
- **THEN** validation reports only the follow-up group

### Requirement: Planning step repairs a group without work
When the human accepts the offer to fix `tasks.md`, the planning step SHALL move the notes of a group without work above the first `##` group and remove the heading. It SHALL keep every line of the notes and SHALL NOT turn them into a story. It SHALL tell the human that the notes can move to `design.md`.

#### Scenario: Follow-up section repaired
- **WHEN** the planning step fixes a `tasks.md` with a `## Workflow follow-up` group that holds two bullets
- **THEN** both bullets stand above the first `##` group, the heading is gone, and the file passes the validator and the kept-lines check
