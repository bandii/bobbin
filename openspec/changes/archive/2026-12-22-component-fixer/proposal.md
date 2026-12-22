# Proposal

## Why

A component can set `models.fixer` in `bobbin.yaml`. Bobbin accepts the value and ignores it. Example: `api` sets `fixer: sonnet`, the full tests fail after a story in `api`, and Bobbin still starts the fix story with the top-level `opus`. The human gets no error and no warning.

The spec `lessons-learned` also says that a verify-gate block is friction. The conductor does not see a block that the worker fixes in the same attempt, so it cannot draft a lesson from it. The spec and the behavior differ.

## What Changes

- A fix story tries the component's fixer first, one time. Then the top-level fixer takes over with all its attempts, as today.
- The component is taken from the last story that merged before the full run failed.
- A component's `fixer` stays optional. Without it, only the top-level fixer runs.
- **BREAKING**: when a component sets `fixer`, `bobbin.yaml` must also set the top-level `models.fixer`. Without it, validation fails.
- When both fixers are the same model, Bobbin warns that the same model can repeat the same failed fix. The warning appears where the config is validated and at the start of a run. The run continues.
- A verify-gate block alone is no longer friction. A used-up budget still is, because it is a failed attempt.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-config`: the component fixer needs a top-level fixer, and equal fixers give a warning.
- `epic-lock`: a fix story gets one attempt with the component's fixer before the top-level fixer.
- `epic-execution`: the model choice for fix stories, and the fixer warning at the start of a run.
- `lessons-learned`: a verify-gate block alone is not friction.

## Impact

- Code: `plugin/lib/validate-config.js`, `plugin/lib/epic-start.js`, `plugin/lib/epic-prepare.js`.
- Skill text: `plugin/skills/conductor/SKILL.md`.
- Tests: `test/lib/validate-config.test.js`, `test/lib/epic-start.test.js`, `test/lib/epic-prepare.test.js`, `test/packaging/conductor.test.js`.
- Docs: `docs/design.md`.
- A component fixer adds at most one attempt to each fix story. No new dependency and no new setting.
- The change `ownership-check-scope` edits some of the same files. Merge and archive it before this change runs. It also makes `/bobbin:setup` show config warnings, which this change relies on.
