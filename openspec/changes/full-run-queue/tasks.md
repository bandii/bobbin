# Tasks

## 1. Full-run lock helper
Story: lock-lib
Paths: plugin/lib/full-lock.js, test/lib/full-lock.test.js
Acceptance: `plugin/lib/full-lock.js` takes, checks, takes over and releases `.bobbin/full.lock` as in design decisions 1, 2, 3 and 6, and waits as in decision 4

- [x] 1.1 Create `plugin/lib/full-lock.js` with `tryTake(main, { change, pid, minutes, now })`, `isDead(holder, now)`, `release(main, holder)` and `take(main, opts)`, following design decisions 1, 2, 3 and 6. `tryTake` returns `{ ok: true, holder }` or `{ ok: false, holder }` with the current holder. Use `ensureBobbinDir`, a temporary file and `fs.linkSync`. Pass the process check, the clock and the sleep through an optional `deps` argument, so tests can replace them.

  Verify with tests in a new `test/lib/full-lock.test.js`, named `@full-run-queue ...`, in a temporary folder: a first take succeeds and the file holds `pid`, `change`, `since` and `until`; a second take with a live holder fails and names the holder; a holder whose process check throws `ESRCH` is taken over; `EPERM` counts as alive; a holder past `until` is taken over; a damaged lock file is taken over; release removes only a lock that names the same `pid` and `since`; a guard file older than one minute is removed; `.bobbin/.gitignore` exists after a take; no `.tmp` file is left after a take or a failed take.
- [x] 1.2 Add `take(main, { change, pid, minutes, waitMinutes, pollMs })` that tries every `pollMs` (default 5000) until `waitMinutes` (default 5) are over. It returns `{ ok: true, holder, takenAt }` or `{ ok: false, holder }`.

  Verify with tests in `test/lib/full-lock.test.js`, named `@full-run-queue ...`, with a fake clock and sleep: a lock released during the wait is taken; a lock still held after the wait returns `ok: false` with the holder; `waitMinutes: 0` tries once; two `take` calls on the same dead lock, run with `Promise.all`, give exactly one `ok: true`.

## 2. Tier 3 takes the lock
Story: tier3-lock
Depends: lock-lib
Paths: plugin/lib/tiers.js, plugin/scripts/tier.js, test/lib/tiers.test.js, test/packaging/tier.test.js
Acceptance: `tier.js full` runs steps only while it holds the lock, ends with a waiting result and exit 3 when the lock stays taken, and starts its deadline when it takes the lock

- [x] 2.1 In `runTier3` of `plugin/lib/tiers.js`, take the lock through a new `deps.takeLock` and `deps.releaseLock` (defaults from `full-lock.js`) after the config and worktree checks. Replace `args.deadline` with `args.minutes` and `args.waitMinutes`, and set the deadline to `takenAt + minutes` (design decision 5). Release in a `finally` block. When the lock stays taken, return the waiting result of design decision 4. Add `waiting: false` to the shared base result, and make `exitCode` return 3 for a waiting result. Keep `runTier2` as it is. Update the header comment.

  Verify with tests in `test/lib/tiers.test.js`, named `@full-run-queue ...`: update the test that passes `deadline: 5` to pass `minutes` and check that the deadline equals the fake `takenAt` plus the minutes; a taken lock gives `waiting: true`, the holder, no error, no steps, and `exitCode` 3; a failed step still releases the lock; a missing epic worktree never calls `takeLock`; a thrown error after the take still releases the lock; tier 2 never calls `takeLock`.
- [x] 2.2 In `plugin/scripts/tier.js`, add `--wait-minutes <n>` for `full` (a number, 0 or more, default 5), pass `minutes` and `waitMinutes` to `runTier3`, and keep the deadline from the start for `component`. Add exit code 3 to the header comment and the usage text.

  Verify with tests in `test/packaging/tier.test.js`, named `@full-run-queue ...`: with a lock file in `.bobbin/full.lock` that names the test's own live process and `until` in the future, `tier.js full demo --wait-minutes 0` exits 3, prints `waiting: true` with the holder's change, and runs no step; with a lock that names a dead PID, `tier.js full demo` passes and leaves no `.bobbin/full.lock`; after a normal full run no lock file is left; `--wait-minutes soon` exits 2 with an `error`.

## 3. Conductor handles a waiting full run
Story: conductor-text
Paths: plugin/skills/conductor/SKILL.md, test/packaging/conductor.test.js
Acceptance: the conductor skill treats exit 3 of `tier.js full` as waiting at every place that starts a full run, as in design decision 7

- [x] 3.1 In `plugin/skills/conductor/SKILL.md`, add `waiting` and `holder` to the fields `tier.js` prints, and exit 3 for `full`: another epic of this clone holds the full-run lock. Say what to do once, in the scripts section: say which change holds the lock, start `tier.js full <change>` again in the background at once, keep the epic busy, and count no attempt, lock nothing, start no fix story and ask nothing. Point to it from step 2 (resume), step 4 (after a merge) and step 6 (after a fix story).

  Verify with tests in `test/packaging/conductor.test.js`, named `@full-run-queue ...`: the body names exit 3, `waiting` and `holder`; the text says to start the full run again and that a waiting run is not a failed attempt; steps 2, 4 and 6 mention the waiting case.

## 4. Documentation
Story: docs
Depends: tier3-lock, conductor-text
Paths: docs/design.md, docs/ideas/test-queue.md
Acceptance: the design doc describes the full-run lock, the waiting result and exit 3, and the idea page says which part is built

- [x] 4.1 In `docs/design.md` §9, describe the lock `.bobbin/full.lock`, the takeover, the wait of `--wait-minutes`, the deadline that starts at the lock, the waiting result with exit 3, and that tier 2 and the gate do not take it. In §15, say that full runs of several epics in one clone take turns. In §17, add that the dropped lock file is a different one, and that `.bobbin/full.lock` is scratch data, not run state (design decision 8).

  Verify: `grep -n "full.lock" docs/design.md` finds §9, §15 and §17, and `grep -n "exit code 3\|Exit code 3\|exit 3" docs/design.md` finds the tier script text.
- [x] 4.2 In `docs/ideas/test-queue.md`, set the status to "Built in part by the change `full-run-queue`": one full run per clone with a lock. Say that batching, resource slots and CI stay open, and that the session-only queue was not enough because sessions cannot see each other.

  Verify: `grep -n "full-run-queue" docs/ideas/test-queue.md` shows the new status.

## 5. Tests carry the change tag only
Story: retag
Depends: lock-lib, tier3-lock, conductor-text
Paths: test/lib/full-lock.test.js, test/lib/tiers.test.js, test/packaging/tier.test.js, test/packaging/conductor.test.js
Acceptance: every test this change added or changed is named `@full-run-queue <what it checks>` (with `@tiers` kept where it was), and no test name holds a story key

- [x] 5.1 Rename the tests of this change: remove `@full-run-queue.conductor-text ` in `test/packaging/conductor.test.js`, and the prefixes `lock-lib: ` and `tier3-lock: ` in the other three files. Keep the rest of each name and the test bodies as they are.

  Verify: `git grep -nE "full-run-queue\.(lock-lib|tier3-lock|conductor-text|docs)|(lock-lib|tier3-lock|conductor-text): " -- test` prints nothing, and the story step lists the renamed tests as passed.
