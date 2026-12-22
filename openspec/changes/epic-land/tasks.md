# Tasks

## 1. The landing call

Story: land-script
Paths: plugin/lib/epic-land.js, plugin/lib/tiers.js, plugin/scripts/tier.js, test/lib/epic-land.test.js, test/lib/tiers.test.js, test/packaging/tier.test.js
Acceptance: `tier.js land <story-id> --change <change> --message <text>` runs integrate, tier 2, merge and tier 3, stops at the first problem, and exits 0, 1, 2 or 3 as design.md says

- [ ] 1.1 In `plugin/lib/tiers.js`, add `ms` to every result of `execute()`: the time from the first step's start to the last step's end, and `0` with no steps. For tier 3 the time starts after the lock is taken. Verify with `@epic-land tier 2 result holds its run time` and `@epic-land tier 3 time leaves out the lock wait` in `test/lib/tiers.test.js`, using fake `runSteps` and `takeLock` with fixed clocks.
- [ ] 1.2 Add `plugin/lib/epic-land.js` with `land({cwd, change, story, message, minutes, waitMinutes}, overrides)`. It runs `integrate()`, `runTier2()`, `merge()`, the time check and `runTier3()` in this order, stops at the first problem, and returns the result of design.md ("Result"). All I/O goes through `overrides`. Verify in `test/lib/epic-land.test.js` with fakes: `@epic-land all steps pass`, `@epic-land integrate stage paths stops before tier 2`, `@epic-land tier 2 failure stops before merge`, `@epic-land merge failure stops before tier 3`, `@epic-land tier 3 failure reports stage full and merged true`, `@epic-land taken lock reports full-waiting`.
- [ ] 1.3 In `epic-land.js`, add the time check: run tier 3 only when the time left covers `waitMinutes` plus the sum of the `full` steps' `timeout_minutes` (default 10). Otherwise stop with `full-deferred`. Give tier 3 the time left minus the wait. Verify with `@epic-land too little time left defers tier 3` (100 of 110 minutes used, one 15-minute step) and `@epic-land enough time left runs tier 3 with the rest of the limit` in `test/lib/epic-land.test.js`.
- [ ] 1.4 In `plugin/scripts/tier.js`, add the subcommand `land <story-id> --change <change> --message <text> [--deadline-minutes <n>] [--wait-minutes <n>]`. Exit 0 for a pass, 1 for a stage, 2 for an error, 3 for `full-waiting` and `full-deferred`. Update the header comment. Verify in `test/packaging/tier.test.js` with `@epic-land land without --message exits 2 and changes nothing`, `@epic-land land with a blank message exits 2`, and `@epic-land land in a temp repo merges the story and exits 0`. The last one uses a temp git repo with an epic worktree, a story worktree with a tagged test, and `node --test` steps.

## 2. The conductor lands each story in one call

Story: conductor-land
Depends: land-script
Paths: plugin/skills/conductor/SKILL.md, test/packaging/conductor.test.js
Acceptance: the conductor skill names `tier.js land` for steps 2, 4 and 6, and no longer tells the conductor to call integrate, tier 2 and merge one by one

- [ ] 2.1 In the "Scripts" section of `plugin/skills/conductor/SKILL.md`, describe `tier.js land` with its arguments, its result fields (`stage`, `merged`, `integrate`, `component`, `merge`, `full`) and its exit codes 0 to 3. Remove `integrate` and `merge` from the list of epic subcommands the conductor uses. Verify with `@epic-land the script list names tier.js land and its exit code 3` in `test/packaging/conductor.test.js`. Update the existing tests there that expect `integrate <id> --change <change> --message`, the loop over `['start', 'ready', 'prepare', 'integrate', 'merge', 'discard', 'commit-plan']`, and `scripts/tier.js" component`: they now expect `land` and `full`, and no `integrate`, `merge` or `component` call.
- [ ] 2.2 Rewrite step 4 `done`: run `tier.js land` in the background with the message, wait, and handle `stage` with today's rules. Keep the `commit-msg` rule (rewrite and call again, no attempt counted, hold after a second rejection). On exit 3, start `tier.js full <change>` in the background and keep the epic busy. Add the busy rule of design.md: while a `land` call runs, run no `epic.js` write command (`prepare`, `discard`, `commit-plan`, `lessons --park`) and start no worker. Verify with `@epic-land step 4 calls land and handles exit 3 with tier.js full` and `@epic-land no prepare or discard while a land call runs` in `test/packaging/conductor.test.js`.
- [ ] 2.3 In step 2 (a leftover story to integrate) and step 6 (fix story), use `tier.js land`. In step 6, a green landing unlocks the epic, and stage `full` is a failed fix attempt. Verify with `@epic-land resume and fix stories use land` in `test/packaging/conductor.test.js`, then run `node --test test/lib/*.test.js test/packaging/*.test.js`.

## 3. The report reads landing calls

Story: report-land
Paths: plugin/lib/transcripts.js, plugin/lib/report.js, test/lib/transcripts.test.js, test/lib/report.test.js
Acceptance: a run with `tier.js land` calls gets the same check counts, check times, flaky reruns and red full runs in the report as a run with single tier calls

- [ ] 3.1 In `plugin/lib/transcripts.js`, let `TIER_CALL` also match `land`, and record the story from the first argument after `land`. Verify with `@epic-land findRuns records a land call with its story` in `test/lib/transcripts.test.js`, and check that a `--message` text holding the word "full" does not change the form.
- [ ] 3.2 When a tool result holds a JSON line with `landing: true`, add its `component` and `full` results to `tierResults` with the story. Time these checks by their `ms` instead of the call interval. Keep the call interval as "checks only" time. Verify with `@epic-land a land result adds its tier results and their times` in `test/lib/transcripts.test.js`: one call with `component.ms` 2000 and `full.ms` 80000 gives one story check of 2 s and one full check of 80 s.
- [ ] 3.3 Count red full runs from landing JSONs, as design.md ("Report", red full runs) says. In `transcripts.js`, add one full-run outcome per landing JSON with `full` not `null` (`full.ok` gives pass or fail), in transcript order together with the `tier.js full` runs. In `plugin/lib/report.js`, count episodes on that one list. Do not use the exit codes of `land` calls. Verify with `@epic-land land with stage full is one red episode` and `@epic-land land that fails at tier 2 is not red` in `test/lib/report.test.js`, then run `node --test test/lib/*.test.js test/packaging/*.test.js`.
