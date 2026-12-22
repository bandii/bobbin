# Spec Delta

## MODIFIED Requirements

### Requirement: Memo ownership hint
When `openspec/lessons.md` belongs to no component of `bobbin.yaml`, the epic script SHALL report it. The conductor or `/bobbin:go` SHALL tell the human that stories cannot change the memo and setup warns about it, and SHALL show the path to add to a component's `paths`. Bobbin SHALL NOT edit `bobbin.yaml`.

#### Scenario: Memo not owned
- **WHEN** the only component for OpenSpec files has `paths: ["openspec/changes/**", "openspec/specs/**"]`
- **THEN** the human is told that stories cannot change `openspec/lessons.md` and setup warns about it, and is shown the path to add
