# Design

## Context

`plugin/commands/go.md` acts on one `step` of the go script. It goes on by itself only after `propose` and `stories`. It ends at `commit`, `review`, `archive-blocked` and `archive`, and the `run` step hands the rest of the session to the conductor. See proposal.md (Why) for the problem. The spec delta of `guided-flow` has the new behavior.

## Goals / Non-Goals

**Goals:**
- One `/bobbin:go` call takes a change as far as the human's answers allow.
- A finished change leaves no worktree, branch or gate file behind.
- The go script, the conductor, the planning skill and the archive check stay as they are.

**Non-Goals:**
- `/bobbin:go` does not commit or merge for the human, even when asked in a question.
- The `archive` step still ends the call with a commit request.
- No change to the archive check of `archive-gate`. A squash-merged epic still blocks the archive until the cleanup removes it.
- No change to headless behavior.

## Decisions

### 1. A loop in the command text

The command runs `go.js <change>`, acts on the step, and runs `go.js <change>` again, until a step ends the call. Each step row in `go.md` says either "then check again" or "end".

| `step` | The command |
|---|---|
| `propose` | calls `openspec-propose`, then checks again |
| `stories` | shows `errors`, calls `bobbin:planning`, then checks again |
| `commit` | shows the diff and asks (decision 2) |
| `run` | calls `bobbin:conductor`, then checks again (decision 3) |
| `review` | points to `bobbin/<change>` and asks (decision 2) |
| `archive-blocked` | shows `problems`; when the only block is the unmerged epic branch, asks about a squash merge (decision 7) and checks again; otherwise ends |
| `archive` | report, archive, cleanup (decision 6), commit request, end |

- Why: the go script already keeps no state and reads git. A new check after each answer is all that is needed. Alternative: a new script mode that waits for a commit. Rejected, because it adds code for what one more script call does.

### 2. Questions at `commit` and `review`

The command asks with `AskUserQuestion`. The answers:

| Step | Options |
|---|---|
| `commit` | "I committed, continue here" / "Stop, I start a fresh session" |
| `review` | "I merged it, archive now" / "Stop" |

- With "continue" or "merged", the command checks again. When the step is the same as before, it says what is still missing (the uncommitted files, or that the branch is not merged) and asks again.
- With "stop", it ends. At `commit` it suggests `/bobbin:go <change>` in a fresh session.
- Example: the user answers "I committed" but forgot `design.md`. The script still returns `commit` with `uncommitted: [".../design.md"]`. The command names that file and asks again.

### 3. No step runs twice in one call

A step that does work runs at most once per call: `propose`, `stories` and `run`. When the next check returns one of these steps again, the command shows the result and ends.

- Example: the conductor stops after a failed story because the human chose "Stop". The next check returns `run` again. The command ends with the conductor's summary and does not start the run again.
- `cleanup` runs at most once per call too.
- Example: the planning skill leaves a group without `Paths`. The next check returns `stories` again. The command shows the errors and ends.
- Why: this keeps the loop finite without a counter file. The finish of the conductor needs no new signal: when the run finished, the next check returns `review` or `archive`.

### 4. The fresh session stays an option

The `commit` question names the reason for a fresh session: the run needs the room. The human decides. A short change can run in the same session; a large one is better started fresh.

### 5. Cleanup in the epic script

New subcommand `epic.js cleanup <change> [--dry-run] [--force]`, in a new module `plugin/lib/epic-cleanup.js`. It uses the path and branch helpers of `epic-start.js` and the story removal of `epic-prepare.js`.

What belongs to the change:

| Kind | Name |
|---|---|
| Epic worktree | `.bobbin/epics/<change>` |
| Epic branch | `bobbin/<change>` |
| Story worktrees | `.bobbin/worktrees/<change>` and `.bobbin/worktrees/<change>.*` |
| Story branches | `bobbin-story/<change>` and `bobbin-story/<change>.*` |
| Gate files | `.bobbin/gate/*.json` whose `story` is `<change>` or starts with `<change>.` |

The `.` in the pattern keeps change `add-upload` from matching `add-upload-v2`.

The epic state is one of these:

| `epic` | Meaning |
|---|---|
| `absent` | no branch `bobbin/<change>` |
| `merged` | the branch is an ancestor of `HEAD` |
| `unmerged` | anything else; `lost` lists the files the branch changed since its merge base with `HEAD` whose content differs in `HEAD` |

- Without `--force`, the script removes things only when `epic` is `absent` or `merged`, no story worktree is left, and the change has no unticked task. An archived change has no unticked task. Otherwise it removes nothing, prints `needsForce` with the reasons, and exits 1.
- With `--force`, it removes everything in the table. It uses `git worktree remove --force` and `git branch -D`.
- With `--dry-run`, it prints the same result with the would-be removals and changes nothing.
- It always runs from the main checkout and never touches `HEAD` or the user's files.
- Result: `{ ok, change, epic, lost, needsForce, removed: { worktrees, branches, gateFiles } }`.
- Why no automatic squash detection: a squash or rebase merge leaves the branch out of `HEAD`'s history, and a content check cannot tell it apart after the archive. The archive moves `openspec/changes/<change>/tasks.md`, so that file always differs. Example: `bobbin/guided-flow` in this repository differs in `openspec/changes/guided-flow/tasks.md` and in `test/packaging/inventory.test.js`, which a later change edited. So the script lists `lost` and the human decides.
- Alternative: let `/bobbin:go` run `git worktree remove` and `git branch` itself. Rejected, because the command runs no git write command; all git writes go through scripts, as in the conductor.

### 6. Where `/bobbin:go` runs the cleanup

The cleanup step is the same everywhere:

1. Run `epic.js cleanup <change> --dry-run`.
2. When it lists nothing, say nothing.
3. When `needsForce` is empty, run `epic.js cleanup <change>` and name what was removed.
4. Otherwise show `needsForce` and `lost`, and ask: "Remove them anyway" / "Keep them". With "remove", run `epic.js cleanup <change> --force`.

It runs at these points:

- `archive` step: after the archive skill, before the commit request. The cleanup changes no tracked file, so the commit request stays the same.
- `found: archived`: say the change is archived, then run the cleanup step.

### 7. Squash merge at `archive-blocked`

When the only problem is the unmerged epic branch, run `epic.js cleanup <change> --dry-run` and show `lost`. Ask: "It was squash-merged, clean up and archive" / "Stop". With the first answer, run `epic.js cleanup <change> --force` and check again. The next check finds no epic branch and returns `archive`.

- Example: the human merged `bobbin/add-upload` with "Squash and merge" on GitHub and pulled. Today `/bobbin:go` shows a `git branch -D` hint and ends. With this change it asks once and goes on to the archive.

## Risks / Trade-offs

- [The session has little room left when the run starts] → The `commit` question offers the fresh session, and the conductor's rules for usage limits apply unchanged.
- [The human answers "continue" again and again without committing] → Each answer costs one script call and changes nothing. The human can always choose "Stop".
- [The human confirms a squash merge that did not happen] → The question shows `lost` first, so the human sees which files the branch would take with it.
- [Cleanup runs while another session runs the change] → Without `--force` it refuses while a story worktree exists or a task is unticked. Example: a run just started, so `bobbin/add-upload` equals `HEAD` and looks merged; the unticked tasks still make the cleanup refuse.
- [A headless session reaches a question] → The headless rule stays: at the first question it writes a summary of the state and the next step, and ends.

## Manual checks

Run these after the epic is merged and before the archive. Use a scratch git repo with `bobbin.yaml`, OpenSpec 2.4.1, and `claude --plugin-dir <stable copy of plugin/>` in an interactive session.

1. Call `/bobbin:go "add a hello script"`. When asked, commit the change folder and choose "I committed, continue here". Confirm that the run starts in the same call.
2. In a new change, choose "I committed, continue here" without committing. Confirm that the command names the uncommitted files and asks again.
3. Let the run finish. Confirm that the command points to `bobbin/<change>` and asks whether it is merged. Merge it, choose "I merged it, archive now", and confirm that the archive step starts.
4. After the archive, confirm that `.bobbin/epics/<change>` and `bobbin/<change>` are gone and that `git worktree list` shows only the main checkout.
5. Call `/bobbin:go guided-flow` in this repository (archived, epic left behind). Confirm that it lists the leftovers with `lost` and asks before it removes the branch. Call `/bobbin:go commit-messages` (merged by ancestry) and confirm that it cleans up without asking.
6. With `claude -p`, call `/bobbin:go "add a hello script"`. Confirm that it ends at the commit question with a summary.
