# Design

## Context

See proposal.md for the reason. Today `tier.js full <change>` runs the `full` steps in `.bobbin/epics/<change>` with a deadline of 110 minutes from its start (`DEFAULT_DEADLINE_MINUTES`). The conductor starts it as a background Bash call with `timeout: 7200000` (120 minutes). The logic is in `runTier3` of `plugin/lib/tiers.js`, and every I/O call goes through `deps`, so tests can replace it.

Each conductor session knows only its own epic. Two sessions in one clone share only the main checkout and its `.bobbin/` folder.

## Goals / Non-Goals

**Goals:**
- At most one tier 3 run per clone runs steps at a time.
- A dead holder never blocks the clone.
- Waiting never shortens a run, never kills the background Bash call, and never counts as a failure.

**Non-Goals:**
- Batching several merges into one full run (option 1 of the idea page).
- Resource slots for tier 1 and tier 2 (option 2).
- A lock across clones or machines.
- A fair order of waiters. The first waiter that checks after a release takes the lock.

## Decisions

### 1. One lock file, created complete

The lock is `.bobbin/full.lock` in the main checkout, created with `ensureBobbinDir`. It is JSON: `{ "pid": 4711, "change": "add-upload", "since": "<ISO time>", "until": "<ISO time>" }`. `until` is the moment the holder's deadline ends, plus 5 minutes.

To take it, write the JSON to a temporary file `.bobbin/full.lock.<pid>.tmp`, then `fs.linkSync(tmp, lock)` and remove the temporary file. A hard link fails with `EEXIST` when the lock exists, on Windows, macOS and Linux alike. So the lock never exists half written, and a reader never sees an empty file.

Alternatives: `fs.openSync(lock, 'wx')` and then a write has a short moment with an empty file, which a reader would have to guess about. A lock directory (`mkdir`) needs a second file for the content.

### 2. Dead or alive

A holder is dead when one of these is true:
- `process.kill(pid, 0)` throws `ESRCH`. `EPERM` means the process runs. This works the same on Windows.
- The time now is past `until`. This covers a reused PID and a holder that hangs.
- The file cannot be parsed. A complete file is always valid JSON (decision 1), so such a file is damaged.

### 3. Takeover through a guard file

Two waiters can find the same dead lock. Removing it without care lets the second waiter remove the fresh lock of the first. So a takeover works like this:

1. Create the guard `.bobbin/full.lock.takeover` with `'wx'`. When that fails, wait and check again.
2. Read the lock again. When it is the same dead holder (same `pid` and `since`), remove it.
3. Remove the guard, and try to take the lock as in decision 1.

A guard older than one minute is left from a crash and is removed. The guard is held only for a few milliseconds.

### 4. Wait, then give up with exit code 3

`runTier3` checks the config and the epic worktree first. Then it tries to take the lock every 5 seconds, for at most 5 minutes (`--wait-minutes <n>` on `tier.js`, default 5). When the lock is still taken, the result is:

```json
{ "tier": "full", "change": "add-upload", "ok": false, "error": null, "waiting": true,
  "holder": { "change": "add-search", "pid": 4711, "since": "..." }, "cutOff": false, "steps": [], ... }
```

`exitCode` returns 3 for it. Every other result has `waiting: false`. Tier 2 results do not change, except that they carry `waiting: false` from the shared base.

Alternative: wait inside one call until the lock is free. That breaks the 120-minute limit of the background Bash call when the other run is long.

### 5. Deadline starts at the lock

`tier.js` passes the run length in minutes, not a fixed deadline. `runTier3` sets `deadline = <time the lock was taken> + minutes`. Waiting at most 5 minutes plus a 110-minute run gives 115 minutes, under the 120-minute limit. Tier 2 keeps its deadline from the start, because it does not wait.

### 6. Release

`runTier3` releases the lock in a `finally` block. It removes the file only when it still names its own `pid` and `since`, so a run whose lock was taken over after its `until` does not remove the new holder's lock. A run that is killed hard, for example by a tree kill on Windows, runs no `finally`. Decision 2 then lets the next run take over.

### 7. Conductor

The conductor treats exit 3 as "the full run waits": it says once which change holds the lock, and starts `tier.js full <change>` again in the background at once. The epic stays busy: no merge, no new worker. It counts no attempt, does not lock the epic, starts no fix story and does not ask. This applies at all three places that start a full run: resume, after a merge, and after a fix story.

### 8. Docs

`docs/design.md` §17 lists "the lock file" as dropped, and the idea page wanted no queue file. The new file is scratch data in `.bobbin/`, like the gate counters, and holds no run state: deleting it loses nothing. §9, §15 and §17 say this. The idea page gets the status "built in part by `full-run-queue`", because batching and resource slots stay open.

## Risks / Trade-offs

- [A waiter can wait for many rounds behind a long suite] → Each round is one short background call. The conductor says once which change holds the lock.
- [No fair order: a third epic can take the lock before an earlier waiter] → With two or three epics per clone this is rare. A queue order would need more files.
- [A killed holder can leave its step processes running until they end] → The takeover only frees the lock. The step's own `timeout_minutes` still ends them. The risk is the same as today.
- [A hard link needs a file system with links] → NTFS, APFS and ext4 support them. When `linkSync` fails with another code than `EEXIST`, the run reports an error and runs no step.
- [A clock change can make `until` wrong] → The PID check comes first. A wrong `until` can only make a takeover early or late by the size of the change.

## Manual checks

Run these after the epic is merged and before the archive, with a stable copy of the plugin.

1. In a scratch repo with a `full` step that sleeps 8 minutes, start two changes in two terminals with `claude -p "/bobbin:run <change>" --plugin-dir <stable copy>`. Confirm that the second conductor says which change holds the lock, starts the full run again, and counts no failed attempt. Confirm that both runs end green.
2. While a full run of the scratch repo runs, close its session hard. Start the other change. Confirm that its full run takes over the lock without waiting.

## Migration Plan

Nothing to migrate. Older runs without the lock do not exist after the update, because the plugin is one copy. Remove the change to roll back; a left `.bobbin/full.lock` is then ignored.
