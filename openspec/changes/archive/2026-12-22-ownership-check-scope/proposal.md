# Proposal

## Why

The config validator fails when any tracked file in the repository belongs to no component. It runs this check on every config load, so one unrelated file blocks every change at every step. Example: a README commit added `assets/logo.png`, and `/bobbin:go` then refused to archive a change that was already merged. `/bobbin:go` also reported this config error as the step `stories`, so the human was sent to fix stories that were valid.

The real risk is a story that changes a file with no component, because then no tests run for it. Two existing checks already stop that: story `Paths` must lie in a component, and the merge queue rejects files outside a story's `Paths`. The repository-wide check adds nothing to them.

## What Changes

- An unowned tracked file is no longer a config error. **BREAKING** for anyone who relied on the error to keep `bobbin.yaml` complete.
- `/bobbin:setup` and `bobbin-scan` still list unowned tracked files, as a warning: "these files belong to no component; stories cannot change them".
- `/bobbin:go`, `/bobbin:run` (epic start and lessons) and the gate do not check ownership of all tracked files.
- Unchanged: a story path outside every component fails the story check, and the merge queue rejects files outside a story's `Paths`.
- `/bobbin:go` gets a new step `config` for an invalid `bobbin.yaml`. It shows the errors and ends. The step `stories` is only for invalid stories.
- The lessons memo hint changes its reason: an unowned `openspec/lessons.md` no longer stops the next run. It only gives a setup warning, and stories cannot change it.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `project-config`: "Components own paths" no longer fails validation for an unowned tracked file. It warns, and only where setup and scan ask for the check.
- `project-scan`: the "every tracked file has an owner" scenario checks for no unowned-file warning, not a passed error check.
- `project-setup`: setup shows the config warnings, including unowned tracked files.
- `guided-flow`: a new `config` step comes before the story check. The story check no longer covers config errors.
- `lessons-learned`: the memo ownership hint gives the new reason.

## Impact

- Code: `plugin/lib/validate-config.js` (ownership becomes an opt-in warning), `plugin/lib/setup.js` and `plugin/scripts/scan.js` (ask for the check), `plugin/lib/go.js` (step `config`).
- Commands and skills: `plugin/commands/go.md`, `plugin/commands/setup.md`, `plugin/skills/conductor/SKILL.md` (lessons hint text).
- Tests: `test/lib/validate-config.test.js`, `test/lib/go.test.js`, `test/packaging/scan.test.js`, and the comment in `test/packaging/stories.test.js`.
- Docs: `docs/design.md` §5 (`bobbin.yaml`) and the `/bobbin:go` step table.
- This repository's `bobbin.yaml` needs no change for the fix. But the installed plugin still has the bug, so it blocks this change too. Add `"assets/**"` to the `repo` component's `paths` before you run this change with `/bobbin:run`.
