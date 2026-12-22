# Spec Delta

## ADDED Requirements

### Requirement: Planning step reads the lessons memo
When `openspec/lessons.md` exists, the planning step SHALL read it and apply the lessons that touch the change. Lessons SHALL be advice, not rules: no script or hook checks them. Lessons SHALL NOT lift the planning rules.

#### Scenario: Lesson about a story split
- **WHEN** the memo says that stories touching `src/db/schema.ts` and `src/db/migrations/**` must be one story
- **THEN** the planning step keeps those tasks in one story

#### Scenario: No memo
- **WHEN** `openspec/lessons.md` does not exist
- **THEN** the planning step works as before and says nothing about lessons
