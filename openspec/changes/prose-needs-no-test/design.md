# Design

## Context

The gate and the merge queue both call `hasTaggedTest` in `plugin/lib/gate.js`. It returns false when no added line in a test file carries the change tag. A prose story has no test to add, so the worker invents one. See proposal.md.

## Goals / Non-Goals

**Goals:**
- A story that changes only prose passes without a new test.
- The instructions stop asking for wording tests.

**Non-Goals:**
- Detect a weak test in a story that also changes code. Only the instructions cover this.
- Delete existing tests in a user's project.
- Change the rule for a story that only deletes tests.

## Decisions

**1. Put the exception in `hasTaggedTest`.** It returns true when every changed file ends in `.md` (any letter case). One change covers the gate and the merge queue.

**2. "Prose" means `.md` only, with no setting.** Alternatives:

| Alternative | Why not |
|---|---|
| A prose component with `tests: none` in `bobbin.yaml` | Works today, but every user must set it up and split `paths`. |
| A new `bobbin.yaml` setting | More to learn, for a case with one sensible answer. |
| Also `.mdx` and `.txt` | `.mdx` holds code. `.txt` often holds data, such as `requirements.txt`. |

**3. Steps still run.** The exception removes only the demand for a tagged line. A link check or a document build in the steps still blocks the story.

## Risks / Trade-offs

- [A project reads `.md` files as data, such as a parser fixture or a content site] → A change to only such files no longer needs a tagged test. The existing tests still run.
- [A worker changes only a prompt file, where behavior matters] → A wording test did not check that behavior either. Use a manual check.
- [The exception is a guess about intent] → A story with any other file type keeps the guard.

## Migration Plan

Release a new plugin version. To roll back, install the previous version. No stored data changes.

The running plugin is a stable copy without this change. Keep the code and the prose edits in one story, so the old gate finds a tagged test.

## Manual checks

1. Make a scratch repo with a component that has `tests` globs covering a `README.md` path and a test folder.
2. Run `claude -p "/bobbin:run <change>" --plugin-dir <stable copy of the new plugin>` on a change whose only task edits `README.md`.
3. Confirm that the story merges and adds no test file.
