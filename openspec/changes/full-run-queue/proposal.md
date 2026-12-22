# Proposal

## Why

Two epics in one clone can run their full test suites at the same time. They then fight for CPU, ports, databases and temp folders, and a suite can fail only because the other one runs. For example, the epics `add-upload` and `add-search` both merge a story, both start `tier.js full`, and both e2e suites try to bind port 5432.

The idea page `docs/ideas/test-queue.md` wanted the queue in the session. A session cannot see another session, so only a small lock in the shared `.bobbin/` folder can coordinate two epics.

## What Changes

- `tier.js full` takes a lock file in `.bobbin/` of the main checkout before it runs a step. Only one full run per clone runs at a time. All worktrees of the clone share the lock.
- The lock is created atomically. It names the process, the change and the time.
- A lock whose process is dead, or whose time is past, is taken over. Two waiters cannot both take it.
- While another full run holds the lock, `tier.js full` waits for at most a few minutes. When the lock is still taken, it ends with a new "waiting" result and exit code 3. It does not fail and it is not an error.
- The time limit of a full run starts when the lock is taken, so waiting does not shorten the run. Waiting plus the run still fits in one background Bash call.
- The conductor starts `tier.js full` again after a waiting result. The epic stays busy meanwhile. A waiting result is not a failed attempt, does not lock the epic and does not ask the human.
- Tier 2 (`tier.js component`) and the verify gate do not take the lock.
- The docs drop the rule "no queue file" for this one case and describe the lock as scratch data, like the gate counters.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `verification-tiers`: new requirements for the full-run lock, its takeover, the wait, the time limit and the waiting result; "Epic busy during a full run" also covers a run that waits.

## Impact

- Code: a new `plugin/lib/full-lock.js`, `plugin/lib/tiers.js` (`runTier3`), `plugin/scripts/tier.js` (exit code 3, `--wait-minutes`).
- Skill text: `plugin/skills/conductor/SKILL.md` (scripts section, resume, after a merge, fix stories).
- Tests: `test/lib/full-lock.test.js`, `test/lib/tiers.test.js`, `test/packaging/tier.test.js`, `test/packaging/conductor.test.js`.
- Docs: `docs/design.md` (§9, §15, §17) and `docs/ideas/test-queue.md`.
- No new dependency. `bobbin.yaml` does not change.
