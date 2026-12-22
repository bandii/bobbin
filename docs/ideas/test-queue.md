# Idea: a queue for heavy test runs

**Status:** Built in part by the change `full-run-queue`: one full run per clone, with a lock (`.bobbin/full.lock`, [design §9](../design.md)). Batching (option 1), resource slots (option 2) and CI (option 3) stay open.
**Why not a session-only queue:** the first view below (a queue in the session) was not enough, because two sessions in one clone cannot see each other. A small lock file in `.bobbin/` is the one thing they share.
**Date:** 2026-12-18
**Related:** verification tiers ([design §9](../design.md)), merge queue ([design §10](../design.md)), epic lock ([design §11](../design.md)), shared ports and databases ([design §15](../design.md)), `parallel.max_workers` ([design §8.1](../design.md)).
**Question to come back to:** How should Bobbin schedule heavy test runs so that they neither block the epic for too long nor fight each other for the machine?

## Why it came up

Today tier 3 (`full`) runs after every merge, and the epic is busy while it runs: nothing merges and no new worker starts. That keeps the epic green, but with heavy suites the waiting adds up, and parallel workers do not help:

```
Change with 6 stories, full suite takes 10 minutes
  today: 6 merges x 10 minutes = at least 60 minutes of full runs, one after another,
         however many workers there are
```

A second problem: workers running tier 1 at the same time, plus a tier 2 or tier 3 run, can collide on CPU, ports, a shared database or temp folders. Now the only answer is lowering `max_workers` (§15).

## Options, from least to most effort

### 1. Batch the full run (merge train)

Merge several stories that passed tier 2, then run tier 3 once for all of them. If it passes, all are done. If it fails, find the culprit by running tier 3 on the first half, and so on, or lock the epic and start a fix story as today. Fewer full runs, at the price of a harder failure analysis. The batch size could be a `bobbin.yaml` setting, with 1 meaning today's behavior.

### 2. Resource slots

Steps declare what they need, and the conductor runs at most N steps per resource at a time:

```yaml
resources: { db: 1, cpu-heavy: 2 }
components:
  api:
    component:
      - { name: test, cmd: [...], uses: [db] }
full:
  - { name: e2e, cmd: [...], uses: [db, cpu-heavy], timeout_minutes: 30 }
```

Steps waiting for a resource are queued in the session. Tier 1 inside `verify-gate` would need to take part too, which is the hard part, because the gate runs in a hook, not in the conductor.

### 3. Hand heavy tiers to CI

Push the epic branch and let CI run tier 3, and the conductor waits for the result. This moves the queue to a system that already has one, but adds a remote dependency and credentials.

## Where to draw the line (current view)

- Original view: the queue lives in the session, like the epic lock, with no queue file or daemon. This held for batching, but not for runs of different sessions. The built lock file is scratch data, not run state.
- Option 1 is the smallest change to the conductor. Option 2 is more general but touches the gate.
- Option 3 is the user's own setup. Bobbin could document it, not build it.

## Open questions

- Is the bottleneck the time of tier 3 (option 1) or machine contention (option 2)? Real runs should tell.
- With batching, how does a failure map back to a story for retries and the report?
- Can the gate wait for a resource without hitting the hook time limit?
- Should tier 2 of different stories run in parallel when their components do not share resources?
