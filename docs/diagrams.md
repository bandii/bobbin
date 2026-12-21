# Bobbin in pictures

These diagrams show how Bobbin works. They all use one example change, `add-csv-export`, with two stories: `endpoint` (the API) and `button` (the web page, which depends on `endpoint`).

For the words behind the pictures, see [quick-start.md](quick-start.md) and [design.md](design.md).

1. [The big picture](#1-the-big-picture)
2. [Who does what](#2-who-does-what)
3. [Where a change stands: `/bobbin:go`](#3-where-a-change-stands-bobbingo)
4. [One run: the conductor loop](#4-one-run-the-conductor-loop)
5. [The life of one story](#5-the-life-of-one-story)
6. [The epic branch: green, busy, locked](#6-the-epic-branch-green-busy-locked)
7. [A worker finishes: the verify gate](#7-a-worker-finishes-the-verify-gate)
8. [Branches and worktrees](#8-branches-and-worktrees)
9. [The three guards](#9-the-three-guards)

---

## 1. The big picture

From an idea to an archived change. You decide at the dark steps; Bobbin and OpenSpec do the rest.

```mermaid
flowchart LR
    idea(["Idea:<br/>add CSV export"]) --> propose["Propose the change<br/>OpenSpec"]
    propose --> stories["Check the stories<br/>Bobbin planning"]
    stories --> commit1["Commit the change folder<br/>YOU"]
    commit1 --> run["Run the stories<br/>Bobbin conductor"]
    run --> review["Review the epic branch,<br/>open and merge a PR<br/>YOU"]
    review --> report["Report: attempts, tokens, time<br/>Bobbin"]
    report --> archive["Archive the change<br/>OpenSpec, checked by Bobbin"]
    archive --> commit2["Commit the archive<br/>YOU"]

    classDef you fill:#334155,color:#fff,stroke:#334155
    class commit1,review,commit2 you
```

`/bobbin:go` walks you through these steps one call at a time (diagram 3). `/bobbin:setup`, which prepares a repository once, is still planned.

## 2. Who does what

The conductor is your own Claude Code session. It decides and talks to you. Scripts do every git step. Workers only edit files.

```mermaid
flowchart TB
    you((You))
    subgraph session["Your Claude Code session"]
        conductor["Conductor<br/>decides, waits, asks you"]
    end
    subgraph scripts["Bobbin scripts (one JSON line each)"]
        epic["epic.js<br/>branches, worktrees,<br/>commits, ticks"]
        tier["tier.js<br/>tier 2 and tier 3 tests"]
    end
    subgraph workers["Workers (one per story)"]
        w1["worker: endpoint"]
        w2["worker: button"]
    end
    hooks{{"Hooks: verify-gate,<br/>worker-guard, archive-gate"}}
    git[("git: epic branch,<br/>story worktrees")]

    you <-->|questions and answers| conductor
    conductor --> epic
    conductor --> tier
    conductor -->|starts with a brief| w1
    conductor -->|starts with a brief| w2
    epic --> git
    w1 -.->|edits files only| git
    w2 -.->|edits files only| git
    hooks -.->|check| w1
    hooks -.->|check| w2
```

## 3. Where a change stands: `/bobbin:go`

`/bobbin:go` keeps no state. Each call looks at OpenSpec, `tasks.md` and git, picks the first state that fits (top to bottom), and does that step. States marked **stop** hand the turn back to you.

```mermaid
stateDiagram-v2
    direction TB
    [*] --> propose: no tasks.md yet
    propose --> stories: tasks.md written
    stories --> commit: stories valid
    propose --> commit: stories already valid
    commit --> run: you committed (best in a fresh session)
    run --> review: all stories ticked on the epic branch
    review --> archive: you merged the epic branch
    review --> archive_blocked: something still open
    archive_blocked --> archive: problem fixed
    archive --> [*]: archived, you commit

    propose: propose - OpenSpec writes the change
    stories: stories - planning fixes invalid stories
    commit: commit - STOP, you commit the change folder
    run: run - conductor builds the stories (resumes if started)
    review: review - STOP, you review and merge
    archive_blocked: archive-blocked - STOP, shows the problems
    archive: archive - report, then OpenSpec archive
```

The exact order of the checks (from `plugin/lib/go.js`):

| # | If | Step |
|---|---|---|
| 1 | the change folder has no `tasks.md` | `propose` |
| 2 | the stories in `tasks.md` are not valid | `stories` |
| 3 | files in the change folder are not committed | `commit` |
| 4 | the epic branch exists, is not merged, and has unticked stories | `run` (resume) |
| 5 | the epic branch has everything ticked, but your checkout does not yet | `review` |
| 6 | your checkout still has unticked stories | `run` |
| 7 | the archive check finds problems | `archive-blocked` |
| 8 | otherwise | `archive` |

Example: you typed `/bobbin:go add CSV export for orders`, it proposed the change and stopped at `commit`. You commit, open a fresh session and type `/bobbin:go`. It finds the one open change and starts the run.

## 4. One run: the conductor loop

What `/bobbin:run add-csv-export` does, from start to the ready epic branch.

```mermaid
flowchart TD
    start["epic.js start<br/>check bobbin.yaml and stories,<br/>create epic branch if missing"] --> ok{OK?}
    ok -->|stories invalid| plan["Offer planning,<br/>you commit, stop"]
    ok -->|change folder not committed| stopc["Ask you to commit, stop"]
    ok -->|yes| resumed{Resumed run?}
    resumed -->|yes| leftovers["Leftover worktrees:<br/>empty ones are discarded,<br/>ones with work: you choose"]
    leftovers --> full0["Tier 3 first<br/>(finds a red branch again)"]
    resumed -->|no| ready
    full0 --> ready

    ready["epic.js ready<br/>which stories may start now?"] --> done{All done?}
    done -->|yes| finish(["Tell you: epic branch<br/>bobbin/add-csv-export is ready"])
    done -->|stuck, nothing running| ask["Ask you"]
    done -->|no| dispatch["prepare worktree,<br/>start a worker in background"]
    dispatch --> wait["Wait for a worker"]
    wait --> result{Worker result}
    result -->|done| integrate["epic.js integrate<br/>commit, rebase, check paths<br/>and tagged tests"]
    result -->|failed| retry["Failed attempt:<br/>retry or escalate (diagram 5)"]
    result -->|blocked| ask
    integrate -->|ok| t2["tier.js component<br/>tier 2"]
    integrate -->|problem| retry
    t2 -->|pass| merge["epic.js merge<br/>tick boxes, fast-forward epic"]
    t2 -->|fail| retry
    merge --> t3["tier.js full<br/>tier 3 on the epic branch"]
    t3 -->|pass| ready
    t3 -->|fail| lock["Epic locked:<br/>fix story (diagram 6)"]
    retry --> ready
    lock --> ready
```

Workers run in parallel. Integration, tier 2, merge and tier 3 happen **one story at a time**, so the epic branch stays green.

## 5. The life of one story

Take the story `button`. It waits for `endpoint`, then a worker builds it. With the default `retries: { worker: 2, escalator: 1 }` it gets two tries on `sonnet` and one on `opus` before you are asked.

```mermaid
stateDiagram-v2
    direction TB
    [*] --> todo
    todo --> waiting: not allowed to start yet
    waiting --> todo: reason gone
    todo --> running: prepare worktree, start worker

    running --> integrating: worker says done
    running --> failed_attempt: worker says failed
    running --> held: worker says blocked

    integrating --> tier2: integrate ok
    integrating --> failed_attempt: budget, empty, commit, conflict or untagged
    integrating --> held: paths (files outside the story)

    tier2 --> merged: tier 2 passes
    tier2 --> failed_attempt: tier 2 fails

    failed_attempt --> running: attempts left (worker model, then escalator)
    failed_attempt --> held: no attempts left

    held --> asked
    asked --> running: retry with your note
    asked --> todo: story edited or split, or spec re-planned
    asked --> skipped: skip
    asked --> [*]: stop the run

    merged --> [*]: boxes ticked on the epic branch

    waiting: waiting (depends, overlap, limit, blocked-by-held)
    failed_attempt: failed attempt (worktree discarded)
    held: held
    asked: asked (you choose)
    skipped: skipped (dependants stay blocked)
```

Things to know:

- **Why a story waits.** `depends`: `button` needs `endpoint` merged first. `overlap`: another running story may touch the same files. `limit`: all worker slots are taken. `blocked-by-held`: a story it depends on is held.
- **Every retry starts clean**: the worktree is discarded and a new one is made from the current epic tip. The worker gets the notes of the earlier failures.
- **Not counted as an attempt**: a commit message rejected by a `commit-msg` hook. The conductor rewrites it once; after a second rejection it holds the story and asks.
- **The integrate stages, in order**: `budget` → `empty` → `commit` → `conflict` → `paths` → `untagged`. Only `paths` goes straight to you; the others count as failed attempts.

When a story is held, the conductor asks something like:

```text
Story add-csv-export.button failed at tier 2 after 3 attempts (2 x sonnet, 1 x opus).
  1. Retry with a note from you
  2. Edit or split the story
  3. Fix the spec and re-plan
  4. Skip it (stories that depend on it stay blocked)
  5. Stop the run
```

Other stories keep running while the question is open.

## 6. The epic branch: green, busy, locked

After every merge the full suite (tier 3) runs on the epic branch. While it runs, nothing else merges and no new worker starts. If it turns red, the branch locks until a fix story repairs it.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> green
    green --> busy: a story merged
    busy --> green: tier 3 passes
    busy --> locked: tier 3 fails (after one rerun)
    locked --> fixing: start fix story add-csv-export.fix-1
    fixing --> busy: fix merged, tier 3 again
    fixing --> fixing: fix attempt failed, try again
    fixing --> asked: attempts used up or plan touched
    asked --> [*]

    green: green - workers start, stories merge
    busy: busy - tier 3 running, no merges, no new workers
    locked: locked - only a fix story may merge
    fixing: fixing - fixer model, same gates
    asked: asked - stays locked, you decide
```

- Workers that already run keep going while the branch is busy or locked. Their finished stories wait in line.
- Fix stories live only in the session, not in `tasks.md`. They tick no boxes.
- The lock is not saved anywhere. A resumed run always runs tier 3 first, so a red branch is found again.

## 7. A worker finishes: the verify gate

A worker cannot just say "done". When it tries to stop, `verify-gate` runs the story's own tests again, using `bobbin.yaml` from your main checkout (so a worker can't loosen the rules by editing its copy).

```mermaid
sequenceDiagram
    participant C as Conductor
    participant E as epic.js
    participant W as Worker (endpoint)
    participant G as verify-gate
    participant T as Story tests (tier 1)

    C->>E: prepare add-csv-export.endpoint
    E-->>C: worktree, paths, model, brief
    C->>W: start with the brief (background)
    W->>W: write code and tagged tests,<br/>run the story steps
    W->>G: RESULT: done
    G->>T: run the steps again
    alt tests pass and a tagged test exists
        T-->>G: pass
        G-->>W: allowed to stop
        W-->>C: STORY / RESULT: done / REASON
    else something fails
        T-->>G: fail
        G->>G: count the failure in .bobbin/gate
        G-->>W: blocked, here is the failing output
        W->>W: fix and finish again
    end
    Note over G,W: After max_failed_verifications (default 3)<br/>the gate tells the worker to finish with RESULT: failed.<br/>The conductor later sees stage "budget"<br/>and counts a failed attempt.
```

Example: the `endpoint` worker forgot to tag its test with `add-csv-export.endpoint`. The tests pass, but the gate blocks with "no tagged tests". The worker adds the tag and finishes again.

## 8. Branches and worktrees

Your main checkout is never touched. All the work happens in folders under `.bobbin/`, which ignores itself in git.

```mermaid
gitGraph
    commit id: "main: change committed"
    branch "bobbin/add-csv-export"
    checkout "bobbin/add-csv-export"
    commit id: "endpoint (Story: ...endpoint)"
    commit id: "button (Story: ...button)"
    checkout main
    merge "bobbin/add-csv-export" id: "your PR merge"
    commit id: "archive add-csv-export"
```

| Branch | Folder | Who uses it | Lives until |
|---|---|---|---|
| your branch (e.g. `main`) | your checkout | you | always |
| `bobbin/add-csv-export` | `.bobbin/epics/add-csv-export` | conductor, via `epic.js` | you merge it and archive |
| `bobbin-story/add-csv-export.endpoint` | `.bobbin/worktrees/add-csv-export.endpoint` | one worker | the story merges or the attempt is discarded |

Each story becomes **one commit** on the epic branch: the code plus its ticked boxes, with a `Story:` trailer. Story branches are rebased and fast-forwarded, so the epic history is a straight line.

## 9. The three guards

Hooks that run inside your Claude Code session. They catch mistakes; they are not a security boundary (see the README for the known gaps).

```mermaid
flowchart LR
    subgraph wg["worker-guard (before a tool runs)"]
        a1["Worker runs Bash<br/>or an MCP tool"] --> a2{"read-only git?<br/>MCP tool listed<br/>in bobbin.yaml?"}
        a2 -->|yes| a3[allowed]
        a2 -->|no| a4["blocked:<br/>finish with RESULT: blocked"]
    end
    subgraph vg["verify-gate (when a worker stops)"]
        b1["Worker says done"] --> b2{"story tests pass,<br/>tagged test present?"}
        b2 -->|yes| b3[may stop]
        b2 -->|no| b4[blocked, fix it]
    end
    subgraph ag["archive-gate (when you type an archive prompt)"]
        c1["/openspec-archive-change<br/>add-csv-export"] --> c2{"all stories ticked,<br/>no worktrees left,<br/>epic branch merged?"}
        c2 -->|yes| c3[archive goes ahead]
        c2 -->|no| c4[blocked, problems listed]
    end
```

| Guard | Hook event | Checks |
|---|---|---|
| `worker-guard` | `PreToolUse` on `Bash` and `mcp__*` | Workers only: no git writes, only the MCP tools listed in `bobbin.yaml` |
| `verify-gate` | `SubagentStop` | Workers only: a `done` needs passing story tests and a tagged test |
| `archive-gate` | `UserPromptSubmit` | Archive prompts you type: the change must be finished and merged |
