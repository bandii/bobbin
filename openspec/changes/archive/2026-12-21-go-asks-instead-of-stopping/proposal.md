# Proposal

## Why

`/bobbin:go` stops at every point that needs the human, so one change takes three or more calls. Example: the plan is proposed, `/bobbin:go` asks for a commit and stops; the user commits and must type `/bobbin:go add-upload` again. The command can ask the question itself and go on when the answer allows it.

A finished change also leaves things behind. After the archive, the epic worktree `.bobbin/epics/<change>`, the branch `bobbin/<change>` and old gate files stay until the human removes them by hand. In this repository, `commit-messages` and `guided-flow` are archived, but their epic worktrees and branches still exist.

## What Changes

- `/bobbin:go` becomes a loop. After each step it runs the go script again and acts on the new step, until a step ends the call.
- At the `commit` step it shows the diff and asks: "I committed, continue here" or "Stop, I start a fresh session". With "continue" it checks again. If the folder is still uncommitted, it asks again. If it is committed, it goes on to the run.
- When the conductor finishes and reports the epic as ready, `/bobbin:go` runs the go script again instead of ending.
- At the `review` step it asks: "I merged it, archive now" or "Stop". With "merged" it checks again and goes on to the archive when the merge is found.
- The fresh session is an option, not a forced stop.
- New: a cleanup is the last step. After the archive, `/bobbin:go` removes the change's epic worktree, epic branch, leftover story worktrees and branches, and gate files. It does this through a new `epic.js cleanup <change>` subcommand.
- Cleanup removes things without asking only when the epic branch is merged into the current branch. Otherwise, for example after a squash merge, it lists the files that differ and asks first.
- `/bobbin:go <change>` on an archived change offers the cleanup when something is left over. When a squash-merged epic branch is the only thing that blocks the archive, the `archive-blocked` step asks about it, cleans up and goes on to the archive.
- Unchanged: `/bobbin:go` runs no git write command itself, keeps no state file, and in a headless session stops at the first question with a summary. The go script does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `guided-flow`: "One command for the whole flow", "Human commits the plan", "Run step" and "Merge is the human's" change from "stop" to "ask, then continue or stop". "Choosing the change" and "Archive step" add the cleanup. New requirement "Cleanup step".
- `plugin-packaging`: "Epic script" gains the `cleanup` subcommand.
- `epic-execution`: new requirement "Epic cleanup" for what the cleanup removes and when it asks.

## Impact

- `plugin/lib/epic-cleanup.js` (new), `plugin/scripts/epic.js`: the `cleanup` subcommand, with tests.
- `plugin/commands/go.md`: the loop, the questions at `commit` and `review`, and the cleanup.
- `test/packaging/go.test.js`: checks for the loop, the questions and the cleanup.
- `docs/design.md` §8 and §8.2: the epic script list and the guided flow.
- No change to `plugin/scripts/go.js`, `plugin/lib/go.js`, the archive check or the conductor skill.
