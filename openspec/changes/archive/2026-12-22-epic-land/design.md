# Design

## Context

See proposal.md for the problem. The current code:

- `epic.js integrate` and `epic.js merge` call `integrate()` and `merge()` in `plugin/lib/epic-merge.js`. Both are synchronous and return `{ok, stage, ...}` or `{ok: false, error}`.
- `tier.js component` and `tier.js full` call `runTier2()` and `runTier3()` in `plugin/lib/tiers.js`. Both are async. `runTier3()` takes the full-run lock, waits up to `--wait-minutes` (default 5), and starts its 110-minute deadline when it takes the lock.
- The shell tool stops a background call after 120 minutes. This is why each tier keeps under 110 + 5 minutes.
- The conductor skill (step 4) makes the calls one by one and reads each result.
- `plugin/lib/transcripts.js` finds `tier.js` calls with the regex `TIER_CALL` (`full` or `component`). It reads tier results from tool results: JSON objects with the keys `tier` and `steps`. It times checks from call to notification. `report.js` counts red full runs from the exit codes of `full` calls.

## Goals / Non-Goals

**Goals:**
- One conductor call from a worker's `done` to a merged story with tier 3 passed.
- The same stages, failures and questions as today. The number of calls changes, and the epic is busy for the whole landing call.
- The report stays correct for runs with `land` calls and for old runs without them.

**Non-Goals:**
- Running the whole run as a script. Only the session can start workers (`Agent` tool) and ask the human (`AskUserQuestion`), so the conductor stays a model.
- Folding `ready` or `prepare` into `land`. `ready` needs the list of live workers, which only the conductor knows. This saves one call per story at most.
- Removing `epic.js integrate`, `epic.js merge` or `tier.js component`. They stay for tests and for a human who debugs a run.
- Updating `docs/design.md`. No component owns it, so no story can change it.

## Decisions

**`land` is a subcommand of the tier script.** The tier script is already async, runs in the background, and owns exit code 3 and the time limits. `land` calls `integrate()` and `merge()` from `epic-merge.js` directly. The epic script stays synchronous.

- Alternative: `epic.js land`. Rejected, because the epic script would need an async main and its own time-limit rules for tests.

**Arguments.** `tier.js land <story-id> --change <change> --message <text> [--deadline-minutes <n>] [--wait-minutes <n>]`. `--message` is required, because the conductor always writes the message. The defaults are 110 and 5 minutes, as for `tier.js full`.

**Order and stop rule.** A new `plugin/lib/epic-land.js` runs:

1. `integrate()`. A failure stops with its stage: `budget`, `empty`, `commit`, `conflict`, `paths` or `untagged`.
2. `runTier2()` with the land deadline. A failure stops with stage `component`.
3. `merge()`. A failure stops with stage `merge`.
4. The time check (below). When it fails: stop with stage `full-deferred`.
5. `runTier3()`. A failed step stops with stage `full`. A taken lock stops with stage `full-waiting`.

A pass has no `stage` (`null`).

**Result.** One JSON line:

```json
{"landing": true, "story": "add-upload.parser", "change": "add-upload",
 "ok": true, "stage": null, "merged": true, "ms": 84210,
 "integrate": {...}, "component": {...}, "merge": {...}, "full": {...}}
```

- `component` and `full` are the normal tier results, or `null` when the step did not run.
- `merged` is true from step 3 on. The conductor reads it to know whether the epic moved.
- `error` is set when an error stopped the call before anything changed, as for the other scripts.

**Exit codes**, as in `tier.js`:

| Code | Meaning | Conductor does |
|---|---|---|
| 0 | merged, tier 3 passed | go to dispatch |
| 1 | a reported problem; `stage` names it | the same as for that step today |
| 2 | error, nothing changed | report the error and ask |
| 3 | merged, tier 3 not run (`full-waiting` or `full-deferred`) | start `tier.js full <change>` in the background; keep the epic busy |

**One time limit.** `land` sets `deadline = start + deadline-minutes`. Tier 2 gets this deadline. Before tier 3, `land` checks that `deadline - now` is at least `wait-minutes` plus the sum of the `timeout_minutes` of the `full` steps (default 10 each). If not, it ends with `full-deferred`. Tier 3 then runs with `minutes = (deadline - now) - wait`, so the lock wait plus tier 3 still fits.

- Example: tier 2 takes 3 minutes, the `full` step has `timeout_minutes: 15`. 107 minutes are left, and 5 + 15 = 20 fit. Tier 3 runs.
- Alternative: cut tier 3 off at the land deadline. Rejected, because a cut-off full run is red and would lock the epic for a reason that has nothing to do with the code.

**Run time in tier results.** `execute()` in `tiers.js` adds `ms`: the time from the first step's start to the last step's end. A run with no steps has `ms: 0`. For tier 3 it starts after the lock is taken.

**The epic is busy for the whole landing call.** Today all git writes run in the conductor's foreground, one at a time. With `land`, commit, rebase, fast-forward and worktree removal run in a background process. While a `land` call runs, the conductor runs no `epic.js` write command (`prepare`, `discard`, `commit-plan`, `lessons --park`) and starts no worker. Workers that already run keep going. A worker that returns waits in the merge queue, and a failed attempt waits for its `discard`.

- Example: story B fails while story A lands. Without the rule, `discard B` and A's rebase write to `.git/worktrees/` and `packed-refs` at the same time. On Windows a held lock file then fails one of them.
- Cost: today the conductor can start a worker while tier 2 runs. With this rule it waits until the landing call ends. Tier 2 is short in most repositories, so the loss is small. It is a real loss of parallelism, though.
- Alternative: allow `prepare` and `discard` during `land`, and retry on a git lock error. Rejected, because a retry loop is more code and hides real errors.

**Conductor.** In `SKILL.md`:

- Step 4 `done`: run `tier.js land` in the background with the message, and wait. Handle the result by `stage`, with the same rules as today. A `commit` stage from a rejected `commit-msg` hook is not an attempt: rewrite and call `land` again.
- Step 2 (resume, "integrate"): use `land`.
- Step 6 (fix story): use `land`. A green `land` unlocks the epic. A `full` stage is a failed fix attempt. Exit 3 is handled as a waiting full run.
- The script list names `land` and its result. The single steps leave the conductor's list.

**Report.** In `transcripts.js`:

- `TIER_CALL` also matches `land`. A `land` call records the story from its first argument.
- A tool result with `landing: true` adds its `component` and `full` results to `tierResults`, with the story.
- A check inside a `land` call is timed by the `ms` of its result, not by the call interval. The call interval still counts as "checks only" time when no worker ran.
- Red full runs: the background call's own tool result says only "running in background". The landing JSON comes later, in the tool result of the call that reads the output. So the outcome comes from the landing JSON, not from the call: walk the tool results in transcript order, and add one full-run outcome per landing JSON that ran tier 3 (`full` is not `null`). `full.ok` true is a pass, false is a failure. Merge these outcomes with the `tier.js full` runs by transcript position, so the existing episode count works on one ordered list. A landing JSON with `full: null` (any earlier stage, `full-waiting`, `full-deferred`) adds no outcome. Exit codes of `land` calls are not used for red runs, because exit 1 can come from tier 2.

## Risks / Trade-offs

- [A long tier 2 delays tier 3 to a second call] → This costs one more call, as today. It happens only when tier 2 uses most of the 110 minutes.
- [The conductor never reads the result text of a background call into its transcript] → The report then has no `ms` and no stage for that call. It shows the checks as "not recorded", as it does today for missing tier results.
- [The conductor model keeps using the old single steps from memory of older runs] → The skill no longer lists them, and a packaging test checks that step 4 names `land`.
- [Old transcripts] → They have no `land` calls, and the old parsing stays.
- [Concurrent git writes from the conductor during `land`] → The busy rule above. A packaging test checks that the skill states it.

## Run order

- `component-fixer` also changes `plugin/skills/conductor/SKILL.md` and `test/packaging/conductor.test.js`, and step 6 (fix stories). Run and merge it before this change, and re-read step 6 before story `conductor-land` starts.
- `report-context-size` also changes `transcripts.js` and `report.js`. Run and merge it before this change. Its new "Context per step" section then measures this run, which gives a before and after number.
- Each change runs on its own epic branch from the main branch. Merge an epic into the main branch before the next `/bobbin:run` starts.

## Manual checks

Run these after the epic is merged and before the archive. Use a stable copy of the plugin, not a worktree.

1. Scratch repo with one npm-free Node component, `tests: ["test/**"]`, a `story` step and a `component` step that run `node --test`, and a `full` step `node --test`. Commit a change `add-hello` with one story that adds `hello.js` and a tagged test.
2. Run `claude -p "/bobbin:run add-hello" --plugin-dir <stable copy>`. Confirm in the transcript that, after the worker returns, the conductor makes one `tier.js land` call and no `epic.js integrate`, `tier.js component`, `epic.js merge` or `tier.js full` call.
3. Run `claude -p "/bobbin:report add-hello" --plugin-dir <stable copy>`. Confirm that the Time section shows one story check and one full-suite check with times above zero.
4. In the scratch repo, add a second story whose test fails at the `component` step only. Run again. Confirm that the result names stage `component`, the story is retried, and nothing is merged for the failed attempt.
