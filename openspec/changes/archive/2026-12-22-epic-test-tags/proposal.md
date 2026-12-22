# Proposal

## Why

Tests are tagged with the story ID today (`@add-upload.parser`). Stories and their keys live only in the change's `tasks.md`, and that file is archived with the change, so the story part of a tag tells a reader little afterwards. The change (the epic) is the unit people talk about, and it may match an item in an outside tracker. Tagging tests with the change name is clearer and easier to keep up over time. The cost is accepted: a story step now runs every test of the epic so far, not only the story's own tests.

## What Changes

- **BREAKING** Tests a story adds or changes carry the change name (the epic tag), for example `@add-upload`, instead of the story ID. Story IDs stay everywhere else (commit trailers, worktrees, branches, reports).
- New step placeholders `{change}` and `{change_safe}`. `{id}` and `{id_safe}` are still accepted.
- **BREAKING** The zero-test guard (gate and merge queue) looks for the change tag in the lines the story adds to its test files, not for the story ID anywhere in those files. A tag must end at a clear boundary, so `add-upload` never matches `add-upload-v2`, and an old story-ID tag such as `@add-upload.parser` no longer counts.
- The worker brief asks for the change tag and names the change. A test that already has another change's tag keeps that tag, and the new tag is added next to it.
- `bobbin-scan` proposes story filters and `test_tagging` notes in the epic-tag form.
- Clean-up: every existing test name in `test/` is retagged from `@<change>.<key>` to `@<change>`, and a packaging test blocks the old form from coming back.
- Bobbin's own `bobbin.yaml` (owned by the human) switches its `test_tagging` note and story filters to the change tag.
- Docs: `docs/design.md`, `docs/quick-start.md`. `docs/ideas/epic-test-tags.md` is marked adopted.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `verify-gate`: the zero-test guard checks the change tag in added test lines.
- `epic-execution`: the worker gets the test-tagging instruction with the change name filled in. The merge queue's tagged-test check uses the change tag.
- `project-config`: story steps accept `{change}` and `{change_safe}`.
- `project-scan`: proposed story filters and tagging notes use the change tag.
- `change-planning`: the single-story scenario's tag wording.

## Impact

- Code: `plugin/lib/gate.js`, `plugin/lib/epic-merge.js`, `plugin/lib/steps.js`, `plugin/lib/validate-config.js`, `plugin/lib/epic-prepare.js`, `plugin/lib/scan.js`, `plugin/agents/bobbin-worker.md`, `plugin/skills/bobbin-scan/SKILL.md`.
- Tests: names in all of `test/lib`, `test/packaging` and `test/install` (about 470 tags), plus new tests.
- Users: repositories that tag tests with the story ID must switch their `test_tagging` note and story filters, or their stories fail the guard. Their existing tests can keep their old tags, because only lines a story adds are checked.
