# Proposal

## Why

OpenSpec's task instructions allow a `## Workflow follow-up` section with plain notes at the end of `tasks.md`. Bobbin reads every `##` group as a story, so it rejects the file. The user then sees two errors about missing `Paths:` and `Story:` lines for a section that holds no work. This happened in this repository on 2026-12-22, with the story rule in place.

## What Changes

- The story rule that setup adds to `openspec/config.yaml` forbids `##` groups that are not stories. It names `## Workflow follow-up` and says where the notes go instead: `design.md`.
- The validator gives one clear error for a group that has no story lines and no checkboxes. Today it gives two errors that ask for the wrong fix.
- The planning step repairs such a group. It keeps the notes and removes the heading.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-setup`: the story rule forbids groups that are not stories.
- `change-planning`: a clear error for a group without work, and the repair in the planning step.

## Impact

- Code: `plugin/lib/setup.js` (`STORY_RULES`), `plugin/lib/validate-stories.js`.
- Skill text: `plugin/skills/planning/SKILL.md`.
- This repository's own rule: `openspec/config.yaml`.
- Tests: `test/lib/setup.test.js`, `test/lib/validate-stories.test.js`, `test/packaging/planning-skill.test.js`.
- The change `ownership-check-scope` also edits `plugin/lib/setup.js` and `test/lib/setup.test.js`. Run this change after that one is merged.
