# Design

## Context

The three hooks are implemented (`plugin/lib/gate.js`, `git-command.js`, `archive.js`) and the conductor is still a placeholder. So this change does two things:
- it changes code for the hooks and validators;
- it changes spec text for the conductor (full run after every merge, pausing work during a full run, reading the gate's count file).

The second part is built later, with the conductor. The motivation is in proposal.md and the rules are in the delta specs.

What the code does today, and where it differs from the new specs:
- `validate-config.js` treats `tests` as optional and has `parallel.full_every_merges` (default 5).
- `gate.js`:
  - It already selects owning components only (`steps.selectComponents`).
  - It already counts every block through one `fail()`.
  - Once the counter is exhausted it already allows any finish.
  - It fails a story when no selected component has `tests` globs but some have story steps. The message is "no component of this story has `tests` globs".
- `git-command.js` has a `BLOCKED` set and allows everything else. `git branch <name>` passes because it has no flag.
- `archive.js`:
  - It skips "unmanaged" changes.
  - A missing `tasks.md` is fine unless an epic branch exists.
  - A prompt with no change name checks every active change.
  - It looks only for worktrees named after the story IDs in `tasks.md`.
- `validate-stories.js` accepts the key `fix-1`.

## Goals / Non-Goals

**Goals:**
- Make each spec and the code say the same thing. Where they differed, the decisions taken in the review decide.
- Keep each fix inside the module that owns the rule. No new modules.

**Non-Goals:**
- Building the conductor. The full-run pause and reading the count file are specified for it.
- User-defined agents. They are written down as a parked idea only.
- An integration tier separate from `full`. The `full` steps are the integration, UI and end-to-end tier. A fourth key would add config without a new behavior.

## Decisions

**`tests: none` as an explicit value.** `validate-config.js` accepts `tests` as either a non-empty list of globs or the string `none`. A missing `tests` or an empty list is an error (`missing-tests`). The message is: `Component "<name>" needs "tests": a list of test globs, or "none" if it has no tests (docs, config)`. The validated config gives `tests: []` plus `noTests: true` for `none`, so code that loops over `tests` keeps working.
- Alternative: treat a missing `tests` as "none". Rejected: that is what made the trap possible. A component with test steps and no globs could never pass, and nothing pointed to the cause.

**`full_every_merges` is removed, not kept as a no-op.** It leaves `DEFAULTS.parallel` and the list of known keys under `parallel`. Old configs therefore get the existing "unknown setting (typo?); it is ignored" warning and keep validating.
- Alternative: keep it as an accepted key that is ignored. Rejected: it would document a knob that does nothing.

**The gate and `tests: none`.** In `decide`, `testGlobs` already collects the owning components' `tests`. The changes:
- When `testGlobs` is empty, every owning component has `tests: none` (validation makes sure of that), so the zero-test guard is skipped.
- Story steps still run if there are any.
- The "no steps and no tests" early pass keeps working unchanged.
- The old message about missing `tests` globs is dropped, because validation now prevents that state.

No change for the final verdict: the exhausted counter already allows the stop and keeps the file. The spec now says what the conductor does with it.

**The guard becomes an allow-list.** `git-command.js` replaces `BLOCKED` with `ALLOWED`, the list from the worker-guard spec. `checkGit(args)`:
1. It walks the global options. `-c`, `--config-env` and `--exec-path=…` return a block at once. `-C`, `--git-dir`, `--work-tree`, `--namespace` take a value and are skipped. `--no-pager`, `-P`, `--bare`, `--version` and `--help` are flags.
2. No subcommand (`git --version`) is allowed.
3. A subcommand containing the substitution marker, or starting with `$`, is blocked.
4. `checkout` is allowed only with `--` and without `-b`, `-B`, `--orphan` or `--detach`.
5. `branch` is allowed only when every argument is one of `--show-current`, `--list`, `-l`, `-a`, `--all`, `-r`, `--remotes`, `-v`, `-vv`, `--verbose`, `--no-color`, `--color`, `--contains`, `--no-contains`, `--merged`, `--no-merged`, `--points-at` (the last five take a value).
6. Anything else not in `ALLOWED` is blocked.

The tokenizer, wrappers and shells stay as they are, and so does the name `findBlockedGit`, so the hook and its tests change only where behavior changes. The block message keeps "the conductor commits, merges and switches branches", and adds "Workers may only run read-only git (status, diff, log, show, ...) and `git restore`".
- Alternative: add the missing commands to the block-list. Rejected: git keeps gaining write commands, and every gap fails open.

**Archive rules.** `checkArchive(cwd, change)`:
1. A missing `tasks.md` is a problem: "not planned yet; run /bobbin:go <change>".
2. It parses and runs `validateStories(parsed, { components: null })`. That is the format check without `bobbin.yaml`, so the archive does not depend on the config being valid. Its errors are listed as problems.
3. Ticks, worktrees and the epic branch are checked as before. Worktrees are found by listing `<main>/.bobbin/worktrees/` for names equal to `<change>` or starting with `<change>.`. That covers stories and fix stories. The `.` separator keeps `add` from matching `add-upload.parser`.
4. The squash hint becomes: "merge it first; if it was merged by squash, remove the epic worktree (`git worktree remove .bobbin/epics/<change>`) and delete the branch (`git branch -D bobbin/<change>`)".

`decideArchive` with no name:
- no active change → allow;
- one → check it;
- several → block, listing them, with `/<typed command> <change>`.

`parseArchivePrompt` returns the typed command name for that.

Ticks are read from the checkout where the prompt runs (`git rev-parse --show-toplevel` of `cwd`). The code already does this: that is the checkout OpenSpec archives in. The spec text is corrected, not the code.

**Reserved story keys.** `validate-stories.js` adds `reserved-key` for keys matching `^fix-\d+$`, with the message "story key "fix-1" is reserved for the conductor's fix stories; choose another key". The gate keeps detecting fix stories by `/\.fix-\d+$/`.

**The full run after every merge (spec only).** One more merge-queue step: after the fast-forward the conductor runs `full` in the background and waits. While it waits, the merge queue and dispatch are paused. This replaces the merge counter. It also makes the "final full run" fall out naturally, and the flaky rerun and epic lock apply unchanged.
- Alternative: keep the interval for slow suites. Rejected by the review: a red epic is found one merge late at most, and pausing keeps the machine from running heavy suites next to new workers.

**Docs.**
- `design.md`:
  - §5: `tests: none` in the example and the defaults, no `full_every_merges`.
  - §6: the reserved key.
  - §7: the guard's allow-list and the archive rules.
  - §8/§9/§10: full after every merge and the busy epic.
  - §18: the new parked idea and the placeholder start values.
- `quick-start.md`: its example config.
- `README.md`: the guard paragraph.
- `docs/ideas/user-agents.md`: the parked idea, in the format of `external-trackers.md`.

## Risks / Trade-offs

- [Existing `bobbin.yaml` files stop validating] → The error says exactly what to add. Bobbin's own config and the test fixture are updated in the same story. Setup's scan will propose `tests` or `tests: none` for each component when it is built.
- [The allow-list blocks a read-only command a worker legitimately needs] → The worker reports `RESULT: blocked` with the reason, and the list can grow. A false block costs one retry. A false allow could cost history.
- [A full run after every merge slows long changes with slow suites] → It is the decided trade: correctness and machine load over throughput. `timeout_minutes` and the background run keep it bounded.
- [Blocking changes without stories also blocks archiving a change applied by hand with `/openspec-apply-change`] → Such a change only needs `Paths:` lines (the story format rule in `openspec/config.yaml` already asks for them). This repo's own changes have them.
- [`git -c` is blocked even for harmless uses like `-c color.ui=never`] → Workers do not need it. The message says why.

## Migration Plan

Users update `bobbin.yaml`: add `tests` globs or `tests: none` to each component, and drop `full_every_merges`. No data migration. Rollback is reverting the commit. Old count files in `.bobbin/gate/` keep the same format.
