# Tasks

## 1. Cleanup subcommand
Story: cleanup
Paths: plugin/lib/epic-cleanup.js, plugin/scripts/epic.js, test/lib/epic-cleanup.test.js, test/packaging/epic.test.js
Acceptance: `node plugin/scripts/epic.js cleanup <change> [--dry-run] [--force]` removes the change's leftovers as in design decision 5, prints one JSON line, and exits 0, 1 when it needs `--force`, or 2 on bad arguments

- [ ] 1.1 Create `plugin/lib/epic-cleanup.js` with `cleanup(main, change, { dryRun, force }, overrides)` (design decision 5). Use `epicPath`, `epicBranch`, `storyWorktree` and `storyBranch` of `epic-start.js`, and the gate file reading of `epic-prepare.js`; export a helper from `epic-prepare.js` only through its existing exports, and do not copy their logic. Find the story worktrees, story branches and gate files of the change by the name rules of the table in design decision 5. Compute `epic` (`absent`, `merged`, `unmerged`) and `lost`. Find unticked tasks in the change's `tasks.md` when the change folder is active. Return `{ ok, change, epic, lost, needsForce, removed: { worktrees, branches, gateFiles } }`: without `--force`, remove nothing when `needsForce` is not empty; with `--dry-run`, change nothing.

  Verify with tests in `test/lib/epic-cleanup.test.js`, named `@epic-execution.cleanup @go-asks-instead-of-stopping.cleanup ...`, in temp git repos built like `test/lib/epic-prepare.test.js`. Cover every scenario of the "Epic cleanup" requirement in the change's `specs/epic-execution/spec.md`: merged epic, squash-merged epic (a squash commit of the branch on `HEAD`, reported `unmerged`), unmerged epic with `lost`, leftover story worktree, run in progress (unticked tasks, epic equal to `HEAD`), forced cleanup of a dirty story worktree, and change `add-upload-v2` left untouched by `cleanup add-upload`. Also check that `--dry-run` leaves `git worktree list`, `git branch` and `.bobbin/gate/` the same.
- [ ] 1.2 In `plugin/scripts/epic.js`, add the subcommand `cleanup <change> [--dry-run] [--force]` to the header comment, `ALLOWED`, `USAGE` and the dispatch. `--dry-run` and `--force` take no value, so parse them as flags. Exit 1 when `needsForce` is not empty and `--force` is not given.

  Verify with a test in `test/packaging/epic.test.js`, named `@epic-execution.cleanup @go-asks-instead-of-stopping.cleanup ...`, that starts the script with `process.execPath`: after a whole cycle and a merge of the epic into `HEAD`, `cleanup <change>` exits 0 and `git worktree list` shows only the main checkout; `cleanup <change> --dry-run` on an unmerged epic exits 1 and changes nothing; `cleanup <change> --foo` exits 2.

## 2. Go command loop and cleanup
Story: command
Depends: cleanup
Paths: plugin/commands/go.md, test/packaging/go.test.js
Acceptance: `/bobbin:go` checks the next step again after each step, asks at `commit` and `review` instead of stopping, runs a step that does work at most once per call, and runs the cleanup step as in design decisions 1 to 7

- [ ] 2.1 In `plugin/commands/go.md`, change the "Act on the step" section to the loop of design decision 1:
  - say that the command runs `go.js <change>` again after each step, until a step ends the call;
  - in the table, mark each row with "then check again" or "end", as in the table of design decision 1;
  - `commit`: show the diff and the untracked files, ask the human to commit, then ask with `AskUserQuestion` with the options "I committed, continue here" and "Stop, I start a fresh session" (design decisions 2 and 4). With "stop", suggest `/bobbin:go <change>` in a fresh session, because the run needs the room;
  - `run`: call `bobbin:conductor`, then check again. Remove "The conductor owns the rest of the session";
  - `review`: say the epic is ready, suggest a pull request from `bobbin/<change>`, then ask with the options "I merged it, archive now" and "Stop";
  - after "continue" or "merged", when the check returns the same step, name what is still missing and ask again (design decision 2); for `review`, remind the human to pull the main branch after a merge on the server;
  - add the rule of design decision 3: `propose`, `stories`, `run` and the cleanup run at most once per call; when the check returns one of them again, show the result and end;
  - keep the rules on `tasks.md`, missing skills and headless sessions unchanged.

  Verify with tests in `test/packaging/go.test.js`. Name them `@guided-flow.command @go-asks-instead-of-stopping.command ...` and keep the existing tests. They read the file and check: the body contains "I committed, continue here", "Stop, I start a fresh session", "I merged it, archive now" and "at most once per call"; the body no longer contains "owns the rest of the session"; the existing checks still pass.
- [ ] 2.2 In `plugin/commands/go.md`, add a "Cleanup step" section with the four steps of design decision 6, using `node "${CLAUDE_PLUGIN_ROOT}/scripts/epic.js" cleanup <change>` with `--dry-run` and `--force`. Ask with the options "Remove them anyway" and "Keep them". Run it:
  - in the `archive` row, after the archive skill and before the commit request;
  - for `found: archived` in "Resolve the argument", after saying the change is archived;
  - in the `archive-blocked` row, as in design decision 7, with the options "It was squash-merged, clean up and archive" and "Stop".

  Change the git rule to: "Never run a git write command yourself: no `commit`, `merge`, `push` or `worktree`. The only git writes are the epic script's cleanup. The human commits."

  Verify with tests in `test/packaging/go.test.js`, named `@guided-flow.command @go-asks-instead-of-stopping.command ...`: the body contains `scripts/epic.js`, `cleanup`, `--dry-run`, `--force`, "Remove them anyway" and "It was squash-merged, clean up and archive"; the existing check for "no `commit`, `merge`, `push` or `worktree`" and for no `git commit|merge|push|worktree` command line still passes. Run `node --test --test-name-pattern "@go-asks-instead-of-stopping" test/packaging/go.test.js`.

## 3. Design document
Story: docs
Paths: docs/design.md
Acceptance: `docs/design.md` describes the `cleanup` subcommand and says that `/bobbin:go` asks at the commit and review points, goes on in the same call, and cleans up after the archive

- [x] 3.1 In `docs/design.md` §8, in the paragraph "The epic script", add `cleanup <change> [--dry-run] [--force]` to the subcommands, with one sentence: it removes the change's epic worktree and branch, story worktrees and branches, and gate files, and needs `--force` unless the epic branch is absent or merged into the current branch, no story worktree is left and no task is unticked. A squash-merged epic needs `--force`, after the human confirms.

  Verify: `grep -n "cleanup <change>" docs/design.md` finds the line.
- [x] 3.2 In `docs/design.md` §8.2, change the first paragraph from "call again and again ... stops where it needs you" to: one call goes on step by step and asks you where it needs you. In the table, change the `uncommitted` row to "shows the diff, asks you to commit, then continues here or stops for a fresh session (the run needs the room)". Change the `all done, epic branch not merged` row to "says the epic is ready for review and asks whether you merged it. You merge". In the `merged` row, add "removes the epic worktree and branch with `epic.js cleanup`" before "and asks you to commit". Add one sentence after the table: a step that does work (propose, planning, run, cleanup) runs at most once per call.

  Verify: `grep -n "fresh session" docs/design.md` finds the new `uncommitted` row, `grep -n "epic.js cleanup" docs/design.md` finds the `merged` row, and `grep -n "call again and again" docs/design.md` finds nothing.
