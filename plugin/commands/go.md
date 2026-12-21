---
description: Take a change from an idea to its archive, one step per call, and ask before each step that changes the repository
argument-hint: [change | file | text]
---

Run this command from the repository root. It finds the next step of a change and acts on it. The script only reads.

## Resolve the argument

`$ARGUMENTS` is one of these. Take the first that fits:

1. Empty: run `node "${CLAUDE_PLUGIN_ROOT}/scripts/go.js"`. It prints `{ ok, changes: [{ change, step }] }`. With 0 changes, ask for a source (a change name, a file or text). With 1, continue it. With several, list them with their steps and ask which one.
2. One word that is a valid change name (lowercase letters, digits and hyphens): run `node "${CLAUDE_PLUGIN_ROOT}/scripts/go.js" <word>`. With `found: active`, continue that change. With `found: archived`, say so (the result names the folder in `archivedAs`) and stop. With `found: unknown`, go to 3.
3. A path to an existing file, relative to the repository root: the file is the source.
4. Anything else: the whole argument is the text source.

Pass only a valid change name to the script. Never put free text or a file name on a shell command line. When the script prints `ok: false`, show its `error` and stop.

## Act on the step

For a change, run `go.js <change>` and act on its `step`:

| `step` | What you do |
|---|---|
| `propose` | Call the skill `openspec-propose` with the `Skill` tool: with the source, or, for an existing change without `tasks.md`, with the change name so the skill continues it. Then run `go.js <change>` again and act on the new step. |
| `stories` | Show `errors`. Call the skill `bobbin:planning` with the change. Then run `go.js <change>` again and act on the new step. |
| `commit` | Show the diff of the change folder and its untracked files (`uncommitted`). Ask the human to commit them. Suggest a fresh session for the next `/bobbin:go`. Stop. |
| `run` | Call the skill `bobbin:conductor` with the change (with `resume: true` it continues the run). The conductor owns the rest of the session. |
| `review` | Say the epic is ready. Suggest a pull request from `bobbin/<change>`. Stop. |
| `archive-blocked` | Show `problems`. Stop. |
| `archive` | Offer to run `node "${CLAUDE_PLUGIN_ROOT}/scripts/report.js" <change> --save`. Call the skill `openspec-archive-change` with the change. Ask the human to commit the report and the archive together. Stop. |

Call every skill with the `Skill` tool. Do not run the script again between the report and the archive.

## Missing skills

For `propose` and `archive` the result has `skills`. When the skill you need is missing, name it (`openspec-propose` or `openspec-archive-change`), point to the installer (`install --check`), and stop.

## Rules

- Never write to git: no `commit`, `merge`, `push` or `worktree`. The human commits.
- Never edit `tasks.md`. The conductor ticks the boxes.
- Headless: when `AskUserQuestion` is not available or returns no answer, write a summary of the state and the next step, and end.
