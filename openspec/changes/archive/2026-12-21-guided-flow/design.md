# Design

## Context

The behavior is in `openspec/specs/guided-flow/spec.md`. This design does not repeat it. The parts that `/bobbin:go` calls already exist:

| Step | Existing part |
|---|---|
| Propose | OpenSpec skill `openspec-propose` |
| Story check | `stories.js check`, `validate-stories.checkChange`, skill `bobbin:planning` |
| Run | skill `bobbin:conductor` (what `/bobbin:run` starts) |
| Report | `scripts/report.js <change> --save` |
| Archive check | `archive.checkArchive` (the check of `archive-gate`) |
| Archive | OpenSpec skill `openspec-archive-change` |

Git facts come from `plugin/lib/git.js`: `changedFiles` (includes untracked files), `branchExists`, `isMerged`, `topLevel` and `mainCheckout`.

## Goals / Non-Goals

**Goals:**
- Find the next step without any state, in a deterministic and tested way.
- Keep the command text short. It decides nothing that the script can decide.

**Non-Goals:**
- No new git write step. `/bobbin:go` never commits, merges or edits `tasks.md`.
- No sources from external trackers.
- No change to the conductor, the planning skill, `archive-gate` or the epic script.

## Decisions

### 1. A read-only go script decides the step; the command acts on it

`plugin/scripts/go.js` (logic in `plugin/lib/go.js`) prints one JSON line with the next step. `plugin/commands/go.md` runs the script, then calls the part for that step.

- Why: every other Bobbin flow keeps its logic in a tested Node script and its talk in a Markdown file. A state table in prose is hard to test and easy for the model to misread.
- Alternative: let the command read git and `tasks.md` itself. Rejected, because the order of the checks matters (see decision 3) and only a test can keep it stable.

### 2. The script takes change names only

| Call | Result |
|---|---|
| `node go.js` | `{ ok, changes: [{ change, step }] }` for all active changes |
| `node go.js <name>` | one change: see decision 3 |
| bad name, unknown option, no repository | `{ ok: false, error }`, exit 2 |

The command resolves the argument in this order:
1. No argument: run `go.js`. With 0 changes, ask for a source. With 1, continue it. With several, list them with their steps and ask.
2. One word that is a valid change name: run `go.js <word>`. With `found: active`, continue that change. With `found: archived`, say so and stop. With `found: unknown`, go to 3.
3. A path to an existing file, relative to the repo root: the file is the source.
4. Anything else: the whole argument is the text source.

- Why: free text never goes through a shell command. The command passes the text or file to `openspec-propose` itself.
- An archived change is a folder `openspec/changes/archive/<date>-<name>`. The result names it in `archivedAs`.

### 3. The steps and their order

For an active change the script returns the first row that matches:

| # | Condition | `step` |
|---|---|---|
| 1 | `tasks.md` is missing | `propose` |
| 2 | `checkChange` fails (stories or `bobbin.yaml`) | `stories`, with `errors` |
| 3 | `changedFiles` has files under `openspec/changes/<change>/` | `commit`, with `uncommitted` |
| 4 | `bobbin/<change>` exists, is not merged, and its `tasks.md` has an unticked task | `run`, with `resume: true` |
| 5 | `bobbin/<change>` exists, is not merged, every task on it is ticked, and the checkout's `tasks.md` has an unticked task | `review` |
| 6 | the `tasks.md` of the checkout has an unticked task | `run`, with `resume` set when the epic branch exists |
| 7 | `checkArchive` reports problems | `archive-blocked`, with `problems` |
| 8 | otherwise | `archive` |

- Story check (2) comes before commit (3). So a planning edit is checked before the human commits it, and a ticked change without stories goes to planning, not to the archive.
- Rows 4 and 5 read `tasks.md` from the epic branch with `git show bobbin/<change>:openspec/changes/<change>/tasks.md`. The checkout stays unticked until the merge, so it cannot tell whether the run is done.
- Row 5 needs an unticked checkout because of squash merges. After a squash merge the epic branch is not an ancestor, but the checkout is ticked. That case goes to row 7, whose message says to remove the epic worktree and branch. Without this, every call would say "ready for review".
- Row 7 reuses `checkArchive` as is. It already covers leftover worktrees and squash merges.
- Every result also has `epic: { exists, merged }`.
- Row 1 tests only `tasks.md`. In the spec-driven schema `tasks` is the last artifact, and the propose skill writes the missing ones. Alternative: run `openspec status` from the script. Rejected, because on Windows `openspec` is a `.cmd` program, and the file test is enough.

### 4. Missing OpenSpec skills

For steps `propose` and `archive` the result has `skills: { propose, archive }`. A skill counts as installed when `<dir>/<name>/SKILL.md` exists in one of these folders:
- `.claude/skills` in the repo
- `~/.claude/skills`

The names are `openspec-propose` and `openspec-archive-change`, as installed by OpenSpec 2.4.1. When a needed skill is missing, the command names it and points to the installer (`install --check`), then stops. The script cannot reuse `install/install.js`, because plugin scripts may require only files inside `plugin/`.

### 5. What the command does per step

| `step` | The command |
|---|---|
| `propose` | calls `openspec-propose` with the source; for an existing change without `tasks.md`, with the change name so the skill continues it. Then runs `go.js <change>` again and goes on |
| `stories` | shows `errors`, calls `bobbin:planning` with the change, then runs `go.js` again |
| `commit` | shows `git diff` and the untracked files of the change folder, asks the human to commit, suggests a fresh session for the next `/bobbin:go`, and stops |
| `run` | calls `bobbin:conductor` with the change. The conductor owns the rest of the session |
| `review` | says the epic is ready, suggests a pull request from `bobbin/<change>`, and stops |
| `archive-blocked` | shows `problems` and stops |
| `archive` | offers `report.js <change> --save`, calls `openspec-archive-change <change>`, asks the human to commit, and stops |

- After `propose` and `stories` the command runs the script again in the same call. So one call goes from a new source to the commit request, as the "Headless proposal" scenario asks.
- In the `archive` row the report file makes the folder uncommitted. The command does not run the script again before the archive. The human commits the report and the archive together.
- Headless: the same rule as the conductor. When `AskUserQuestion` is not available or returns no answer, the command writes a summary of the state and the next step, and ends.
- The command calls skills with the `Skill` tool. It cannot type a slash command, so `archive-gate` does not see its archive. Row 7 runs the same check first.

## Risks / Trade-offs

- [A typo such as `/bobbin:go add-uplod` starts a new change named after the typo] → The spec treats unknown text as a source. `openspec-propose` shows the name it derives, and the human sees the change before the commit step.
- [A skill installed in a folder the script does not check is reported as missing] → The two folders are the ones that OpenSpec 2.4.1 and the installer use. The message names the folders it checked.
- [`openspec-propose` asks its own questions in a headless session] → That is the first question, so the session stops there with a summary.
- [Two sessions call `/bobbin:go` on one change] → The run step uses the conductor, which has the epic lock.

## Manual checks

Run these after the epic is merged and before the archive. Use a scratch git repo with `bobbin.yaml`, OpenSpec 2.4.1 and `claude -p --plugin-dir <stable copy of plugin/>`.

1. Headless proposal: `claude -p '/bobbin:go "export orders as CSV"'`. Confirm that a change folder exists, its stories are valid, nothing is committed, and the output asks for a review and a commit.
2. Repeated call: run `claude -p '/bobbin:go <change>'` twice on the uncommitted change. Confirm both show the diff and ask for a commit, and `git status` does not change.
3. Archived change: `claude -p '/bobbin:go <archived change>'`. Confirm it says the change is archived and does nothing else.
4. Archive refused: leave a folder `.bobbin/worktrees/<change>.x` on a finished, merged change, then call `/bobbin:go <change>`. Confirm it shows the worktree problem and the change is not archived.
5. Missing skill: rename `~/.claude/skills/openspec-propose` and call `/bobbin:go "x"`. Confirm it names `openspec-propose` and the installer. Rename the folder back.
