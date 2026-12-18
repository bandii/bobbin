# Design

## Context

Motivation and scope: see proposal.md. What exists today:
- `plugin/lib/steps.js`:
  - `selectComponents(config, files)` returns the owning components in config order.
  - `runStep` runs one argument array without a shell. It kills the process tree at `timeout_minutes` and returns `{ name, ok, code, timedOut, tail, cmd }`. `code: null` covers both a step that could not start and a process ended by a signal (a crash, the OOM killer).
  - `runSteps` stops at the first failure.
- `plugin/lib/git.js`: `git`, `mainCheckout`, `topLevel`, `changedFiles` (worktree status, for tier 1), `branchExists`, `isMerged`.
- `plugin/lib/gate.js`:
  - `loadGateConfig(main)` validates the main checkout's `bobbin.yaml` without the ownership check.
  - It follows the pattern `decide(input, deps)` with injectable I/O, which the tier code copies.
- `validate-config.js`:
  - `depends_on` holds component names only; an unknown name is an error.
  - A missing `full` gives `[]`.
- The conductor will be a skill in the main session. A skill can only run code through Bash, so it needs a script to call.

## Goals / Non-Goals

**Goals:**
- One call per tier run, from the conductor, that prints a result the conductor can parse.
- The same step semantics as tier 1: argument arrays, `{id}` / `{id_safe}`, platform overrides, tree kill.
- Testable without Claude Code. Unit tests inject stubs; a packaging test spawns the script against a temp repo.

**Non-Goals:**
- Deciding when a tier runs. The busy epic, the lock and the human dialogue belong to the conductor.
- The merge queue's tagged-test and allowed-path checks.
- Changing tier 1 or `verify-gate`.
- Streaming progress. The result comes at the end. Claude Code's background-task output file shows live output if the conductor wants it.

## Decisions

**Module split.**
- `steps.js` gains the rerun and the deadline, because both are step-running concerns.
- A new `plugin/lib/tiers.js` holds tier semantics:
  - `tier2Components(config, files)`
  - `runTier2(args, deps)`
  - `runTier3(args, deps)`
  - `defaultDeps()`
- `plugin/scripts/tier.js` is a thin script: it parses arguments, calls `tiers.js`, prints JSON and sets the exit code.

This mirrors `gate.js` and `hooks/verify-gate.js`.
- Alternative: put everything in `steps.js`. Rejected: tier selection needs git and the config loader, and `steps.js` is deliberately I/O-free apart from spawning.

**Direct dependents only** (user decision).
- `tier2Components` takes the owners from `selectComponents`, then adds each component whose `depends_on` names an owner.
- The result is in config order, without duplicates.
- Indirect dependents are left to tier 3, which runs after every merge anyway.

**Changed files for tier 2.**
- New `git.diffFiles(worktree, base)` runs `git diff --name-only --no-renames -z <base> HEAD` in the story worktree.
- `--no-renames` makes a move show up as a delete plus an add, so both owners are selected. Deleted files are included, so their owner's tests run.
- It compares the trees of `<base>` and `HEAD`, not `<base>...HEAD`. After the rebase the two are the same, and comparing trees cannot pick up anything from a stale merge base.
- Uncommitted files are not included. The conductor commits the worker's changes before tier 2 (design.md §10 step 1). A dirty worktree at tier 2 is a conductor bug, so the script reports it as an error instead of guessing.

**Rebase check.**
- `runTier2` first checks `git.isMerged(epic, worktree)`. If the epic tip is not an ancestor of `HEAD`, the result is an error "story <id> is not rebased on <epic>" and no step runs.
- This keeps the spec's "rebased on the current epic tip" from being silently violated.

**Configuration.**
- Both tiers use `gate.loadGateConfig(main)`, which reads the main checkout's `bobbin.yaml`, exactly as tier 1 does.
- `main` comes from `git.mainCheckout(cwd)`, so the script works from any checkout of the repo.

**Paths.**
- Story worktree: `<main>/.bobbin/worktrees/<story-id>`.
- Epic worktree: `<main>/.bobbin/epics/<change>`.
- Epic branch: `bobbin/<change>`.

The script takes only IDs, never paths, so it cannot be pointed outside `.bobbin/`.
- `tier.js component <story-id> --change <change>` gives tier 2. `--change` is needed because a single-story change's ID has no `.`, so the change cannot be derived from the ID.
- `tier.js full <change>` gives tier 3.

**Flaky rerun.**
- `runSteps(steps, { ...opts, rerun: true })` reruns a failed step once.
- `runStep` gains `started` (true once `spawn` succeeded, that is, on the `spawn` event) and `signal`. A step is rerun only when `started && !ok` and it was not cut off by the deadline. So a test runner that crashes on a signal is rerun; that is the flaky case the rerun is for.
- A start failure (missing program, refused `%`/`!` argument) is not rerun, because it would fail the same way.
- Each result gains `attempts` (1 or 2) and `flaky` (true when attempt 2 passed).
- The default stays `rerun: false`, so the gate (tier 1) is unchanged.
- Alternative: a separate `runStepsWithRerun`. Rejected: one loop with an option is less code and keeps one result shape.

**Deadline.**
- `runSteps` accepts `deadline` (an epoch milliseconds value). Before each attempt it computes the remaining minutes and runs the step with `timeout_minutes = min(own, remaining)`.
- When the deadline shortened the timeout and the step timed out, the result gets `cutOff: true`, and that step is not rerun.
- When no time is left before a step starts, it is not started. The run fails with `cutOff: true` on a synthetic result for that step.
- The script sets the deadline to 110 minutes after its start. The Bash tool's background limit is 120 minutes, and the margin covers the tree kill and printing the result. The value is a constant in `tier.js`, with `--deadline-minutes` for tests.
- Alternative: let Bash kill the script. Rejected: on Windows that can leave the test processes running, and the conductor would get no result.

**Result and exit code.** The script prints one JSON object on stdout:

```json
{ "tier": "component", "story": "add-upload.parser", "change": "add-upload",
  "ok": false, "error": null, "cutOff": false,
  "components": ["core", "api"], "files": 4,
  "steps": [{ "component": "core", "name": "test", "ok": true, "code": 0, "attempts": 1, "flaky": false },
            { "component": "api", "name": "test", "ok": false, "code": 1, "attempts": 2, "flaky": false }],
  "failed": { "component": "api", "name": "test", "code": 1, "timedOut": false, "tail": "..." },
  "flaky": [] }
```

- Exit codes: `0` when `ok`, `1` when a step failed or was cut off, `2` when `error` is set (no step ran).
- Output tails appear only in `failed`, which keeps the result small.
- Steps run in config order, component by component. The first failure (after its rerun) stops the run, as `runSteps` already does. A failure in `core` would make a failure in `api` noise anyway.
- With no steps selected the result is `ok: true, steps: []`. This covers a docs-only story, or no `full` steps.

**How the conductor will call it.** This is documented in docs/design.md §9 and built with the conductor.
- It runs `node "${CLAUDE_PLUGIN_ROOT}/scripts/tier.js" ...` with Bash `run_in_background: true` and a `timeout` of 7200000.
- It waits for the completion notification, then parses the single JSON line on stdout.
- No state file is written.

## Risks / Trade-offs

- [A suite that needs more than 110 minutes cannot pass in one run] → The result marks it as cut off, so the human sees the cause. Splitting the `full` steps or raising the limit is a later decision. Bobbin's own suite takes seconds.
- [Rerunning a timed-out step doubles a long wait] → The spec asks for it. The deadline still bounds the total.
- [A dirty worktree at tier 2 is reported as an error and not silently ignored] → It can only happen through a conductor bug, and the error names the files.
- [Stopping at the first failing component hides other failures] → This matches tier 1 and `runSteps`. The fix story or the retry sees the next failure on its next run.
- [`${CLAUDE_PLUGIN_ROOT}` may not be expanded inside skill text] → That only affects the conductor change. The packaging test calls the script by absolute path, and the headless check in tasks.md records how a session reaches it.

## Migration Plan

Additive. The new script, the new module and the new options are off by default in `runSteps`, so tier 1 behaves exactly as before. Rollback is reverting the commits.

## Open Questions

Both were answered by task 4.1 (docs/design.md §18, 2026-12-18): Claude Code fills in `${CLAUDE_PLUGIN_ROOT}` in plugin command files, and a headless `claude -p` session waits for a background Bash task and reads its result.
