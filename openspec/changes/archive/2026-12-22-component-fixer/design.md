# Design

## Context

See proposal.md for the reason. The current code:

- `validateConfig` in `plugin/lib/validate-config.js` merges a component's `models` with the top level into `models`. After that, nobody can see whether the component set `fixer` itself.
- `fixModels(config)` in `plugin/lib/epic-start.js` returns the top-level fixer as `worker` and `escalator`. `prepare` in `plugin/lib/epic-prepare.js` returns it as `model`.
- The conductor uses that `model` for every fix attempt (step 6 of `SKILL.md`).
- `start` returns only the warnings of the story validator. Config warnings do not reach the human at the start of a run.
- The conductor skill does not list a verify-gate block as friction, so only the spec is wrong there.

A failed full run does not name a component. The `full` steps belong to the whole repository.

## Goals / Non-Goals

**Goals:**
- A component's fixer gets one attempt before the top-level fixer.
- The human sees a warning when that attempt repeats the same model.
- The spec and the conductor agree on what friction is.

**Non-Goals:**
- Find the component from the failing test output. Test runners print it in different ways.
- Lessons from verify-gate blocks. The reports already count them as "Failed verifications". We decide again when saved reports show that these blocks cost much.
- A warning when the component fixer is stronger than the top-level fixer.
- A new setting for the number of component attempts.

## Decisions

### 1. The last merged story gives the component

The full run passes after every merge, so the last merged story is the likely cause of a red run. `prepare` for a fix story reads the `Story:` trailers from the epic branch, newest first. It takes the first ID that is a story of `tasks.md`. Fix stories are skipped.

The command is `git log <epic> -E --grep "^Story: <change>" --format=%(trailers:key=Story,valueonly)`. It uses `deps.git`, as the other git steps do.

- Alternative: the conductor passes the story ID. Rejected, because a resumed session does not know it.
- Alternative: use the changed files of the last commit. Rejected, because the worker and escalator models already come from `Paths`.

### 2. Only a fixer that the component sets itself counts

`validateConfig` adds `ownFixer` to each component: the alias, or `null`. `models` stays as it is. `ownFixer` is not a setting; it is only in the checked config.

With several components, the strongest `ownFixer` is used. A component without one is ignored. If the top-level value counted for it, a story in `api` (`haiku`) and `web` (none) would start with `opus` and never try `haiku`.

### 3. `prepare` returns one more field

`fixModels(config, paths)` returns `{component, worker, escalator}`. `component` is the component fixer or `null`. `worker` and `escalator` stay the top-level fixer. Regular stories keep `{worker, escalator}`.

The conductor uses `model.component` for the first attempt when it is not `null`. All other attempts use `model.worker`.

### 4. The component attempt is an extra attempt

| `retries` | Component fixer | Attempts |
|---|---|---|
| `{ worker: 2, escalator: 1 }` | none | 3 x top-level |
| `{ worker: 2, escalator: 1 }` | `sonnet` | 1 x `sonnet`, then 3 x top-level |
| `{ worker: 1, escalator: 0 }` | `sonnet` | 1 x `sonnet`, then 1 x top-level |

Alternative: keep the total the same. Rejected, because with one attempt in total the top-level fixer would never run.

Each new fix story (`fix-2`, `fix-3`) starts with the component fixer again.

### 5. The top-level fixer is required only next to a component fixer

The new error is `missing-fixer`. It appears when a component has `models.fixer` and the top level has no `fixer` key. A wrong top-level alias gives only the existing `unknown-model` error.

Alternative: always require `models.fixer`. Rejected, because every small `bobbin.yaml` without `models` would stop working, although the default `opus` is a clear value.

### 6. The warning

The new warning is `same-fixer`. The text is:

`Component "api": fixer "opus" is the same as the top-level fixer. The component's attempt is a duplicate, and the same model can repeat the same failed fix. Remove it or choose another model.`

`start` puts the `same-fixer` warnings of `checkConfig` before the story warnings. It does not add other config warnings, so a run stays free of warnings that setup already shows. The conductor already shows `warnings` in step 1.

## Risks / Trade-offs

- [The last merged story is not always the cause, for example after a flaky test or a manual change] → The component attempt can be wasted. The top-level fixer still gets all its attempts.
- [A fix story takes one attempt longer] → Only for components that set a fixer.
- [An existing `bobbin.yaml` with a component fixer and no top-level fixer stops working] → The error names the line to add.
- [An old commit with the same change name is in the history] → Only an ID that is in the current `tasks.md` counts, and the newest commit wins.

## Manual checks

Run these after the epic is merged and before the archive. Use a stable copy of the plugin.

1. Make a scratch repo with a component `app` that has `models: { worker: haiku, fixer: haiku }` and top-level `models: { worker: haiku, escalator: sonnet, fixer: sonnet }`. Use `retries: { worker: 1, escalator: 0 }`. Add a `full` step that fails until a file `src/ok.txt` holds a word that no story mentions and the step does not print. Add a change `demo` with one story in `app`.
2. Run `claude -p "/bobbin:run demo" --plugin-dir <copy>` with the allow rules from setup. Confirm that `demo.fix-1` starts with `haiku`, that the next attempt starts with `sonnet`, and that the run then stops with a summary.
3. Set both fixers to `sonnet` and run it again. Confirm that the conductor shows the duplicate warning before the first worker starts.
4. Remove the top-level `fixer`. Confirm that the run stops and names `models.fixer`.
