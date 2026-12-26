---
description: Take a change from an idea to its archive, step by step, and stop for your commit, review and decisions
argument-hint: [change | file | text]
---

Run this command from the repository root. It finds the next step of a change and acts on it. The script only reads.

## Resolve the argument

The argument is: `$ARGUMENTS`

It is one of these. Take the first that fits:

1. Empty: run `node "{{BOBBIN_ROOT}}/generated/scripts/go.js"`. It prints `{ ok, changes: [{ change, step }] }`. With 0 changes, ask for a source (a change name, a file or text). With 1, continue it. With several, list them with their steps and ask which one.
2. One word that is a valid change name (lowercase letters, digits and hyphens): run `node "{{BOBBIN_ROOT}}/generated/scripts/go.js" <word>`. With `found: active`, continue that change. With `found: archived`, say so (the result names the folder in `archivedAs`), run the cleanup step, and stop. With `found: unknown`, go to 3.
3. A path to an existing file, relative to the repository root: the file is the source.
4. Anything else: the whole argument is the text source.

Pass only a valid change name to the script. Never put free text or a file name on a shell command line. When the script prints `ok: false`, show its `error` and stop.

## Act on the step

For a change, run `go.js <change>` and act on its `step`. After each step, run `go.js <change>` again, until a step ends the call.

| `step` | What you do |
|---|---|
| `propose` | Load the skill `openspec-propose` with the `skill` tool and follow it: with the source, or, for an existing change without `tasks.md`, with the change name so the skill continues it. Then check again. |
| `config` | Show `errors`. Say to fix `bobbin.yaml` or to run `/bobbin:setup`, and end the call. |
| `stories` | Show `errors`. Load the skill `bobbin:planning` with the `skill` tool and follow it for the change. Then check again. |
| `commit` | Show the diff of the change folder and its untracked files (`uncommitted`). Name the files and ask the human to review and commit them. Ask no question. End the call with `pauseLine` as the last line. |
| `run` | First call the tool `bobbin_host_check`. When its `ok` is false, show its `errors` and end the call: load no skill and run no script. Otherwise load the skill `bobbin:conductor` with the `skill` tool and follow it for the change (with `resume: true` it continues the run). Start each worker with a `ref` that the check returned in `models`: the entry of the attempt's role (`worker`, `escalator` or `fixer`) first, and only when there is none, the entry of the attempt's effective alias. Do not change the model of your own session. Then check again. |
| `review` | First save the report, without asking: when this call ran the step `run`, or when `savedReport` is false, call the tool `bobbin_host_report` with `change` and `save: true`. Saving failed when the tool is missing or its answer has no `Saved to` line. When `savedReport` is true and this call ran no `run`, keep the saved file. When saving fails, say so and go on. Then say the epic is ready for review, and suggest a pull request from `bobbin/<change>`. Say that the merge is not in the current branch yet, and remind the human to pull the main branch after a merge on the server. Ask no question. End the call with `pauseLine` as the last line. |
| `archive-blocked` | Show `problems`. When the only problem is the unmerged epic branch, run `node "{{BOBBIN_ROOT}}/generated/scripts/epic.js" cleanup <change> --dry-run` and show `lost`. Ask: "It was squash-merged, clean up and archive" or "Stop". With the first answer, run `epic.js cleanup <change> --force` and check again. Otherwise end. |
| `archive` | When `parkedLessons` is not empty, first ask about the lines: one question per line with the `question` tool, at most four per call, options "Add" and "Drop", and the custom answer is the edit. Write the added and edited lines into `openspec/lessons.md` under their `## <topic>` heading (start a new memo with `# Lessons learned (written by Bobbin, edit freely)`). Remove the `[<topic>]` prefix, keep `(<change>, <date>)`, and replace an existing line that says the same thing. Above 30 lesson lines, say so and name the oldest lines as candidates to remove. Then run `node "{{BOBBIN_ROOT}}/generated/scripts/epic.js" lessons <change> --clear`. When `owned` is false, say that stories cannot change `openspec/lessons.md` and setup warns about it. Then go on. Only when `savedReport` is false, offer the report, otherwise keep the saved one: ask "Save the report, then archive" or "Archive without the report". With "save", call the tool `bobbin_host_report` with `change` and `save: true`. When the tool is missing or its answer has no `Saved to` line, say so and go on. When nobody answers this offer, go on without the report. Load the skill `openspec-archive-change` with the `skill` tool and follow it for the change. Run the cleanup step. Ask the human to commit the report (when there is one), the archive and `openspec/lessons.md` together. End. |

Load every skill with the `skill` tool. Do not run the script again between the report and the archive.

Steps that end the call: `config`, `commit`, `review`, `archive`, `run` with a failed host check, and `archive-blocked` unless the human chose the squash-merge cleanup. Steps that check again: `propose`, `stories`, `run`, and `archive-blocked` after that cleanup.

At `commit` and `review` the result has `pauseLine`. Write it unchanged as the last line of your answer, on a line of its own, without Markdown marks and with nothing after it. It names the command that continues the change, so the human commits or merges and then types that command.

`propose`, `stories`, `run` and the cleanup run at most once per call. When the check returns one of them again, show the result and end.

## Cleanup step

Use this step at the points named above. Use the change name:

1. Run `node "{{BOBBIN_ROOT}}/generated/scripts/epic.js" cleanup <change> --dry-run`.
2. When it lists nothing, say nothing.
3. When `needsForce` is empty, run `node "{{BOBBIN_ROOT}}/generated/scripts/epic.js" cleanup <change>` and name what was removed.
4. Otherwise show `needsForce` and `lost`, and ask with the `question` tool: "Remove them anyway" or "Keep them". With "Remove them anyway", run `node "{{BOBBIN_ROOT}}/generated/scripts/epic.js" cleanup <change> --force`.

## Missing skills

For `propose` and `archive`, look at the skills that the `skill` tool lists. Do not use the `skills` field of the script result: it does not describe OpenCode. When the skill you need is missing, name it (`openspec-propose` or `openspec-archive-change`), point to `/bobbin:setup`, which offers to install the skills, and stop.

## Rules

- Never run a git write command yourself: no `commit`, `merge`, `push` or `worktree`. The only git writes are the epic script's cleanup. The human commits.
- Never edit `tasks.md`. The conductor ticks the boxes.
- Parked lessons never stop the archive. A headless call leaves them parked and says so.
- Headless (`opencode run`): when the `question` tool is not available, is rejected or returns no answer, write a summary of the state and the next step, and end.
