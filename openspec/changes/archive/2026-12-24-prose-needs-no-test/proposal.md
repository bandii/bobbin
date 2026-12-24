# Proposal

## Why

Bobbin makes workers write tests that only look for words in a markdown file. The zero-test guard demands a tagged test line, also when a story changes nothing but prose. Such a test fails on a harmless rewording and says nothing about behavior. In this repo about 80 of 809 tests were of this kind.

## What Changes

- The verify gate and the merge queue do not demand a tagged test when every file the story changed ends in `.md`. The story steps and component steps still run.
- The worker does not write a test that only checks the wording of prose.
- The planning step does not write a task that asks for such a test. It asks for a command, a link check or a manual check.
- This repo's task rule in `openspec/config.yaml` says the same.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `verify-gate`: the zero-test guard does not apply to a story that changes only `.md` files.
- `epic-execution`: the merge queue follows the same exception, and the worker writes no wording tests.
- `change-planning`: planning asks for no wording tests.

## Impact

- `plugin/lib/gate.js` (the shared check that `plugin/lib/epic-merge.js` also uses).
- `plugin/agents/bobbin-worker.md`, `plugin/skills/planning/SKILL.md`.
- `openspec/config.yaml`, `docs/design.md`.
- No new setting. `bobbin.yaml` does not change.
