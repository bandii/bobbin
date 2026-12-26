# Bobbin design

This page explains how Bobbin works and why. It is for people and for AI agents. The [specs](../openspec/specs/) hold the exact requirements. When this page and a spec differ, the spec is right.

All examples use one change, `add-csv-export`, with two stories: `endpoint` (the API) and `button` (the web page, which depends on `endpoint`).

## Find the right spec

| Question | Section | Spec |
|---|---|---|
| What does the plugin contain, and where does it write? | [2](#2-parts), [3](#3-where-the-state-lives) | [plugin-packaging](../openspec/specs/plugin-packaging/spec.md) |
| How is a machine prepared from a clone? | [4](#4-setup) | [installer](../openspec/specs/installer/spec.md) |
| How is a repository prepared? | [4](#4-setup) | [project-setup](../openspec/specs/project-setup/spec.md) |
| How is `bobbin.yaml` proposed? | [4](#4-setup) | [project-scan](../openspec/specs/project-scan/spec.md) |
| What can `bobbin.yaml` hold? | [5](#5-bobbinyaml) | [project-config](../openspec/specs/project-config/spec.md) |
| What is a story, and who writes it? | [6](#6-stories) | [change-planning](../openspec/specs/change-planning/spec.md) |
| What does `/bobbin:run` do? | [7](#7-a-run) | [epic-execution](../openspec/specs/epic-execution/spec.md) |
| What does a commit message look like? | [7](#7-a-run) | [commit-messages](../openspec/specs/commit-messages/spec.md) |
| Which tests run when? | [8](#8-tests-in-three-tiers) | [verification-tiers](../openspec/specs/verification-tiers/spec.md) |
| When may a worker say "done"? | [8](#8-tests-in-three-tiers) | [verify-gate](../openspec/specs/verify-gate/spec.md) |
| What happens when the epic branch turns red? | [9](#9-the-epic-branch-green-busy-locked) | [epic-lock](../openspec/specs/epic-lock/spec.md) |
| When does Bobbin ask the human? | [10](#10-failures-and-questions) | [failure-dialogue](../openspec/specs/failure-dialogue/spec.md) |
| What does `/bobbin:go` do next? | [11](#11-the-guided-flow-bobbingo) | [guided-flow](../openspec/specs/guided-flow/spec.md) |
| When is the session compacted? | [11](#compaction) | [guided-flow](../openspec/specs/guided-flow/spec.md), [session-compaction](../openspec/specs/session-compaction/spec.md) |
| How does a repository remember mistakes? | [12](#12-lessons-and-reports) | [lessons-learned](../openspec/specs/lessons-learned/spec.md) |
| Where do the numbers come from? | [12](#12-lessons-and-reports) | [run-report](../openspec/specs/run-report/spec.md) |
| What does Bobbin read, write and send? | [13](#13-guards-and-their-limits) | [Privacy and safety](privacy-and-safety.md) |
| What may a worker call? | [13](#13-guards-and-their-limits) | [worker-guard](../openspec/specs/worker-guard/spec.md) |
| When may a change be archived? | [13](#13-guards-and-their-limits) | [archive-gate](../openspec/specs/archive-gate/spec.md) |

## 1. The idea

Bobbin wraps OpenSpec and replaces its apply step. OpenSpec writes the plan. Bobbin builds it with parallel workers, strict tests, retries and a stronger model as a fallback.

```mermaid
flowchart LR
    idea(["Idea:<br/>add CSV export"]) --> propose["Propose the change<br/>OpenSpec"]
    propose --> stories["Check the stories<br/>Bobbin planning"]
    stories --> commit1["Commit the change folder<br/>YOU"]
    commit1 --> run["Run the stories<br/>Bobbin conductor"]
    run --> review["Review and merge<br/>the epic branch<br/>YOU"]
    review --> report["Save the report<br/>Bobbin"]
    report --> archive["Archive the change<br/>OpenSpec, checked by Bobbin"]
    archive --> commit2["Commit the archive<br/>YOU"]

    classDef you fill:#334155,color:#fff,stroke:#334155
    class commit1,review,commit2 you
```

**Words used here**

| Word | Meaning |
|---|---|
| Change | An OpenSpec change folder, `openspec/changes/<change>/` |
| Story | One `##` group in the change's `tasks.md`; the unit of work for one worker |
| Epic branch | `bobbin/<change>`, where finished stories merge |
| Conductor | Your own Claude Code session during a run |
| Worker | A subagent that builds one story |
| Attempt | One worker's try at a story |

**Out of scope:** an own CLI or server, a ticket store, sandboxing, models from other vendors, and runs over several changes at once in one session.

## 2. Parts

The conductor decides and talks to you. Scripts do every git step of a run. Workers only edit files.

```mermaid
flowchart TB
    you((You))
    subgraph session["Your Claude Code session"]
        conductor["Conductor<br/>decides, waits, asks you"]
    end
    subgraph scripts["Bobbin scripts"]
        epic["epic.js<br/>branches, worktrees,<br/>ready stories"]
        tier["tier.js<br/>lands a story: commit,<br/>tests, ticks, merge"]
    end
    subgraph workers["Workers (one per story)"]
        w1["worker: endpoint"]
        w2["worker: button"]
    end
    hooks{{"Hooks: verify-gate,<br/>worker-guard"}}
    git[("git: epic branch,<br/>story worktrees")]

    you <-->|questions and answers| conductor
    conductor --> epic
    conductor --> tier
    conductor -->|starts with a brief| w1
    conductor -->|starts with a brief| w2
    epic --> git
    tier --> git
    w1 -.->|edits files only| git
    w2 -.->|edits files only| git
    hooks -.->|check| w1
    hooks -.->|check| w2
```

| Part | Type | Job |
|---|---|---|
| `/bobbin:setup` | Command | Prepares a repository |
| `/bobbin:go` | Command | Takes a change from idea to archive |
| `/bobbin:run` | Command | Starts the conductor |
| `/bobbin:report` | Command | Shows the numbers of a run |
| `conductor` | Skill | The run itself |
| `planning` | Skill | Turns task groups into valid stories |
| `bobbin-scan` | Skill | Proposes `bobbin.yaml` |
| `bobbin-worker` | Agent | Builds one story; also used as escalator and fixer, with another model |
| `verify-gate` | Hook, `SubagentStop` | Checks a worker's "done" |
| `worker-guard` | Hook, `PreToolUse` | Limits git, MCP and skill calls of workers |
| `archive-gate` | Hook, `UserPromptSubmit` | Blocks the archive of an unfinished change |
| `compact` | Hooks module, optional | [Compacts the session](#compaction) at the pause points of `/bobbin:go` |

The scripts in `plugin/scripts/` are helpers for these parts, not a command line for users. Each call prints its result and exits. All plugin code is JavaScript without npm dependencies, so it runs the same on Windows, macOS and Linux. It is plain Node.js, except the hooks module, which Claude Code runs itself, without Node.

These are the parts of the Claude Code plugin, which is the baseline. [OpenCode](#16-the-opencode-package) gets a separate package.

Spec: [plugin-packaging](../openspec/specs/plugin-packaging/spec.md)

## 3. Where the state lives

Bobbin has no database and no state file. Everything can be read from OpenSpec and git:

| Question | Answer from |
|---|---|
| Which stories exist? | The `##` groups in `tasks.md` |
| Is a story done? | All its boxes are ticked on the epic branch |
| Is a story running? | Its worktree exists |
| What happened? | Git history and Claude Code's transcripts |

Scratch data lives in `.bobbin/`, which ignores itself through its own `.gitignore`. Bobbin never edits yours.

| Path in `.bobbin/` | Holds |
|---|---|
| `epics/<change>` | Worktree of the epic branch |
| `worktrees/<story-id>` | Worktree of one story |
| `gate/` | Failed-check counters of the verify gate |
| `lessons/<change>.md` | Lessons that wait for your answer |
| `planning/`, `scan/` | Temporary copies for planning and the scan |
| `full.lock` | Lock for the full test run |

You can delete `.bobbin/` between runs. You lose only the lessons that you have not answered.

Attempt counts, held stories and the epic lock live in the session. A new session starts them again. A [compaction](#compaction) is asked to keep them.

Spec: [plugin-packaging](../openspec/specs/plugin-packaging/spec.md)

## 4. Setup

`/bobbin:setup` prepares a repository. It asks before each change, and you can run it again at any time. It:

1. checks Git and Node.js, and offers to install the OpenSpec CLI and its skills;
2. runs `openspec init` when the repository has no `openspec/` folder;
3. adds rules to `openspec/config.yaml`, so OpenSpec writes `tasks.md` in story format and reads the lessons;
4. runs `bobbin-scan`, which finds your projects and proposes `bobbin.yaml`;
5. shows the permission rules that workers need.

Bobbin never writes Claude Code settings. You add the rules yourself: edits under `.bobbin/worktrees/**`, `Bash(cd:*)`, `Bash(node:*)`, `Bash(git:*)`, one rule per test program, and one per listed MCP entry and skill. `Bash(git:*)` looks broad, but `worker-guard` still blocks the git commands that write.

`bobbin-scan` knows .NET, npm, Python and Go projects. It asks when something is unclear, and it writes only after you approve.

The scripts in `install/` are optional. They prepare a machine from a clone of this repository, but they install the released Bobbin: the Claude Code plugin from the marketplace [`bandii/claude-marketplace`](https://github.com/bandii/claude-marketplace), the OpenCode package from npm. A plugin loaded from a clone (`bobbin@bobbin`) counts as installed.

Specs: [project-setup](../openspec/specs/project-setup/spec.md), [project-scan](../openspec/specs/project-scan/spec.md), [installer](../openspec/specs/installer/spec.md)

## 5. `bobbin.yaml`

One file in the repository root tells Bobbin what the parts of your repository are and how to test them. You own it. Agents propose changes in chat; only `bobbin-scan` may write it, after you approve.

```yaml
notes:                          # guidance for the agents
  overall: "The API and its client change together."
  worker: "When a test fails and the cause is not clear, use the skill my-plugin:debug."
  conductor: { file: docs/prompts/conductor.md }

test_tagging: |
  .NET: [Trait("epic", "<change>")]. Vitest: start the test name with "@<change> ".

components:
  api:
    paths: ["src/Api/**", "test/Api/**"]
    tests: ["test/Api/**"]
    models: { worker: opus }    # a hard part starts on the stronger model
    story:                      # tier 1
      - { name: test, cmd: ["dotnet", "test", "test/Api", "--filter", "epic={change}"] }
    component:                  # tier 2
      - { name: test, cmd: ["dotnet", "test", "test/Api"] }
  web:
    paths: ["web/**"]
    tests: ["web/**/*.test.ts"]
    depends_on: [api]
    story:
      - name: test
        cmd: ["npm", "test", "--prefix", "web", "--", "-t", "@{change}( |$)"]
        windows: ["npm.cmd", "test", "--prefix", "web", "--", "-t", "@{change}( |$)"]
    component:
      - name: test
        cmd: ["npm", "test", "--prefix", "web"]
        windows: ["npm.cmd", "test", "--prefix", "web"]
  repo:
    paths: ["*", "docs/**"]
    tests: none                 # docs and root files

full:                           # tier 3
  - { name: all, cmd: ["dotnet", "test"], timeout_minutes: 30 }

models:   { worker: sonnet, escalator: opus, fixer: opus }                # defaults
retries:  { worker: 2, escalator: 1, max_failed_verifications: 3 }        # defaults
parallel: { max_workers: 3 }                                              # default
compact: true                   # compact the session at the pause points; default

mcp: [context7, github/get_file_contents]   # MCP servers or tools for workers; default: none
skills:
  worker: [db-migration]        # optional limit; without it, any skill except bobbin: skills
  planning: []                  # skills the planning step may call
```

What to know:

- **A file outside every component is allowed.** Setup warns about it (`unowned-file`), and stories cannot change it. Every component names its `tests` or says `tests: none`.
- **Commands are argument arrays**, not shell strings. `windows` and `macos` replace `cmd` on that platform. A step stops after `timeout_minutes` (default 10).
- **`{change}`** is the change name. `{change_safe}` uses `_` for other characters, for pytest.
- **Models** are `haiku`, `sonnet`, `opus` or `fable`. A story over several components uses the strongest model among them.
- **A component can set its own `fixer`** under `models`, for a red branch caused by its stories. The top-level `fixer` must then be set too, because it follows when the component fixer fails. If both name the same model, setup gives a warning, since the second attempt would change nothing.
- **`compact`** is `true` or `false`. With `false`, Bobbin asks for no [compaction](#compaction).
- **Notes** are guidance. They never remove a check or a question to you. What must pass belongs in the test steps.
- **MCP** names are those in Claude Code's tool names, `mcp__<server>__<tool>`.
- **Skills** of another plugin: see the [Compound Engineering example](examples/compound-engineering.md).
- Keep secrets out of this file.

Spec: [project-config](../openspec/specs/project-config/spec.md)

## 6. Stories

Each `##` group in `tasks.md` is one story. A few lines under the heading say what it may do:

```markdown
## 2. Export button
Story: button
Paths: web/src/orders/**
Depends: endpoint
Acceptance: the button downloads the file named orders-<date>.csv

- [ ] 2.1 Add the button to the orders page; verify with a component test
```

- **`Story`** is a short key. The story ID is `<change>.<key>`, here `add-csv-export.button`. A change with one group can leave it out; its story ID is the change name.
- **`Paths`** are the only files the story may change.
- **`Depends`** (optional) names stories that must merge first.
- **`Acceptance`** (optional) says what must be true at the end.

**Tests carry the change name as a tag**, for example `@add-csv-export downloads the file`. Tier 1 uses the tag to run only the tests of this change. The tag is not the story ID, because tests outlive the stories.

OpenSpec usually writes the stories, guided by the rule from setup. When they are missing or invalid, the **planning step** offers to fix them. It edits only `tasks.md`, keeps every task line and does not commit. You review and commit.

Spec: [change-planning](../openspec/specs/change-planning/spec.md)

## 7. A run

`/bobbin:run add-csv-export` works through the stories. A first run needs a committed change folder, so it always starts from a plan in git.

```mermaid
flowchart TD
    start["Check bobbin.yaml and stories,<br/>create the epic branch"] --> ok{OK?}
    ok -->|no| stop["Show the problems, stop"]
    ok -->|resumed run| full0["Handle leftover worktrees,<br/>run tier 3 first"]
    ok -->|first run| ready
    full0 --> ready

    ready["Which stories may start?"] --> done{All done?}
    done -->|yes| finish(["Epic branch is ready<br/>for your review"])
    done -->|no| dispatch["Create a worktree,<br/>start a worker"]
    dispatch --> result{Worker result}
    result -->|done| integrate["Commit, rebase,<br/>check paths and tags"]
    result -->|failed| retry["Retry or escalate"]
    result -->|blocked| ask["Ask you"]
    integrate -->|problem| retry
    integrate -->|file outside Paths| ask
    integrate -->|ok| t2["Tier 2"]
    t2 -->|fail| retry
    t2 -->|pass| merge["Tick the boxes,<br/>merge into the epic"]
    merge --> t3["Tier 3 on the epic branch"]
    t3 -->|pass| ready
    t3 -->|fail| lock["Lock the epic,<br/>start a fix story"]
    lock --> t3
    retry --> ready
```

**Workers run in parallel. Merges do not.** One story at a time is committed, rebased, tested and merged.

**Landing.** One script call, `tier.js land`, does all of this for a finished story: commit, rebase, path and tag check, tier 2, merge, tier 3. It stops at the first problem and names the stage, for example `component` when tier 2 fails. While a story lands, no other story merges and no new worker starts. When tier 3 cannot run in the same call, the conductor starts it next.

**Leftovers.** In a resumed run, a leftover story that you want to keep lands after the first tier 3 run has passed.

**How many workers.** `parallel.max_workers` is the ceiling (default 3). `/bobbin:run <change> sequential` or `/bobbin:run <change> 2` lowers it for one run. A story waits when it depends on an open story, when its paths overlap with a running story, or when no slot is free.

### Branches and worktrees

Your own checkout stays as it is. The work happens in folders under `.bobbin/`.

```mermaid
gitGraph
    commit id: "main: change committed"
    branch "bobbin/add-csv-export"
    checkout "bobbin/add-csv-export"
    commit id: "endpoint (Story: ...endpoint)"
    commit id: "button (Story: ...button)"
    checkout main
    merge "bobbin/add-csv-export" id: "you merge"
    commit id: "archive add-csv-export"
```

| Branch | Folder | Lives until |
|---|---|---|
| `bobbin/<change>` | `.bobbin/epics/<change>` | the cleanup after the archive |
| `bobbin-story/<story-id>` | `.bobbin/worktrees/<story-id>` | the story merges or the attempt is discarded |

Each story becomes one commit: the code, its ticked boxes and a `Story: <id>` trailer. The conductor writes the message. It follows your repository's commit rules, or Conventional Commits when there are none.

### The life of one story

```mermaid
stateDiagram-v2
    direction TB
    [*] --> todo
    todo --> running: prepare a worktree, start a worker
    running --> integrating: worker says done
    running --> failed_attempt: worker says failed
    running --> held: worker says blocked
    integrating --> tier2: checks pass
    integrating --> failed_attempt: conflict, no tagged test, ...
    integrating --> held: files outside Paths
    tier2 --> merged: pass
    tier2 --> failed_attempt: fail
    failed_attempt --> running: attempts left
    failed_attempt --> held: no attempts left
    held --> running: you say retry
    held --> todo: you edit the story
    held --> skipped: you say skip
    merged --> [*]

    failed_attempt: failed attempt
    held: held, Bobbin asks you
```

With the default settings a story gets two attempts on `sonnet` and one on `opus`. Each attempt starts in a new worktree from the current epic branch, and gets the notes of the earlier failures.

Specs: [epic-execution](../openspec/specs/epic-execution/spec.md), [commit-messages](../openspec/specs/commit-messages/spec.md)

## 8. Tests in three tiers

| Tier | Runs | Where | When |
|---|---|---|---|
| 1. Story | `story` steps of the changed components: the tests tagged with the change | Story worktree | While the worker works, and again when it says "done" |
| 2. Component | `component` steps of the changed components and of those that directly depend on them | Story worktree, rebased | Before the merge |
| 3. Full | `full` steps | Epic worktree | After every merge, and first in a resumed run |

- Bobbin picks components from the files that really changed, not from the plan.
- A failed tier 2 or tier 3 step runs once more before it counts. Bobbin tells you when the second run passed.
- Tier 3 runs once at a time per clone. A second session waits for `.bobbin/full.lock`. Waiting is not a failure.
- The checks come from `bobbin.yaml` in your main checkout, so a worker cannot loosen them.

### The verify gate

A worker cannot just say "done". The gate runs the story's tests again and looks for a tagged test.

```mermaid
sequenceDiagram
    participant C as Conductor
    participant W as Worker (endpoint)
    participant G as verify-gate
    participant T as Story tests (tier 1)

    C->>W: start with the brief
    W->>W: write code and tagged tests
    W->>G: RESULT: done
    G->>T: run the story steps
    alt tests pass and a tagged test was added
        T-->>G: pass
        G-->>W: may stop
        W-->>C: RESULT: done
    else something fails
        T-->>G: fail
        G-->>W: blocked, with the failing output
        W->>W: fix it and finish again
    end
    Note over G,W: After 3 failed checks (default)<br/>the attempt counts as failed.
```

**The marker.** Each block that counts toward the budget carries one line with the agent ID of the worker and the number of the failure:

```text
verify-gate (failed check 1 of 3):
[bobbin-gate-block agent=a279450f128861049 failure=1]
story step "test" failed (exit 1) for add-upload.parser. Output tail:
```

The run report counts these lines in the worker's transcript, wherever the host stores the message.

**Why it looks for a tagged test.** Many test runners report success when a filter matches nothing. So the story must add a line with the change tag to a test file. Components with `tests: none` need no tag. This catches a forgotten test, not a cheating worker.

**The exception for prose.** A story that changes only `.md` files needs no tagged test, even in a component with `tests` globs. Its story steps still run, so a failing link check or document build blocks it. A story that changes `README.md` and `src/a.js` still needs a tagged test.

Specs: [verification-tiers](../openspec/specs/verification-tiers/spec.md), [verify-gate](../openspec/specs/verify-gate/spec.md)

## 9. The epic branch: green, busy, locked

```mermaid
stateDiagram-v2
    direction LR
    [*] --> green
    green --> busy: a story starts to land
    busy --> green: tier 3 passes, or nothing merged
    busy --> locked: tier 3 fails twice
    locked --> busy: a fix story lands
    locked --> asked: attempts used up

    green: green - stories start and merge
    busy: busy - a story lands, nothing else starts or merges
    locked: locked - only a fix story may merge
    asked: asked - stays locked, you decide
```

- Workers that already run keep going while the branch is busy or locked. Their stories wait in line.
- A **fix story**, for example `add-csv-export.fix-1`, repairs a red branch with the `fixer` model. It exists only in the session and passes the same path check and tier 2. It needs no tagged test.
- When a component of the last merged story sets its own `fixer`, that component fixer gets one attempt on the red branch. After that attempt, the top-level `fixer` follows.
- The lock is not saved. A resumed run starts with tier 3, so it finds a red branch again.

Spec: [epic-lock](../openspec/specs/epic-lock/spec.md)

## 10. Failures and questions

Bobbin does not decide silently. When a story fails after all attempts, it asks:

```text
Story add-csv-export.button failed at tier 2 after 3 attempts (2 x sonnet, 1 x opus).
  1. Retry with a note from you
  2. Edit or split the story
  3. Fix the spec and re-plan
  4. Skip it (stories that depend on it stay blocked)
  5. Stop the run
```

Other stories keep running while the question is open. Bobbin also asks when a worker is blocked, a story changed files outside its `Paths`, a usage limit stops the work, or the repository is in an unexpected state.

**Resume.** Run the same command again after a crash, a restart or a stop. Merged stories stay done, and Bobbin shows you leftover work before it uses or discards it.

**Headless.** `claude -p "/bobbin:run <change>"` cannot ask. It stops at the first question, keeps everything as it is and prints a summary.

Specs: [failure-dialogue](../openspec/specs/failure-dialogue/spec.md), [epic-execution](../openspec/specs/epic-execution/spec.md)

## 11. The guided flow: `/bobbin:go`

`/bobbin:go` reads OpenSpec, `tasks.md` and git, finds the next step and does it. Then it looks again, until a step ends the call. It keeps no state, so you can stop at any point and call it later.

The steps `commit` and `review` are [pause points](#pause-points): the call ends there, and you type `/bobbin:go <change>` again after your commit or merge.

```mermaid
stateDiagram-v2
    direction TB
    [*] --> propose: new idea
    propose --> config: bobbin.yaml not valid
    propose --> stories: stories not valid
    propose --> commit: stories valid
    stories --> commit: fixed
    commit --> run: you committed
    run --> review: all stories merged
    review --> archive: you merged the epic branch
    archive --> [*]: you commit the archive

    propose: propose - OpenSpec writes the change
    config: config - you fix bobbin.yaml
    stories: stories - the planning step fixes them
    commit: commit - asks you to commit the plan
    run: run - the conductor builds, or resumes
    review: review - asks you to merge
    archive: archive - lessons, report, archive, cleanup
```

The script takes the first line that fits:

| If | Step |
|---|---|
| the change has no `tasks.md` | `propose` |
| `bobbin.yaml` is not valid | `config` |
| the stories are not valid | `stories` |
| the change folder is not committed | `commit` |
| the epic branch has open stories | `run` (resume) |
| the epic branch is finished, your checkout is not | `review` |
| your checkout has open stories | `run` |
| the archive check finds a problem | `archive-blocked` |
| none of these | `archive` |

A saved `bobbin-report.md` in the change folder does not count as "not committed". It goes into the commit of the archive.

`archive-blocked` shows the problem. After a squash merge, git cannot see that the epic branch is merged. Then Bobbin lists the files that differ and asks you before it cleans up.

### Pause points

At `commit` and `review`, `/bobbin:go` asks no question. It ends the call, and its last line is the one that the go script returns:

| Step | Last line |
|---|---|
| `commit` | `Safe to compact: the plan is written. Continue with /bobbin:go add-csv-export` |
| `review` | `Safe to compact: the epic is ready for review. Continue with /bobbin:go add-csv-export` |

With `compact: false` the line is only `Continue with /bobbin:go add-csv-export`. No other step has a pause line. `/bobbin:run` has no pause point; call `/bobbin:go` after it to reach the review step.

At `review`, the report is saved first, without a question, because a compacted session can hold less data. It is written again only when the same call finished a run. Otherwise a report that is already there is kept. When saving fails, the call says so and goes on. The archive step offers to save the report only when there is none.

### Compaction

A host compacts only between turns, or when the context is full. So the pause points end the turn, and Bobbin then asks the host for its own compaction. No step waits for it or needs its summary. When the host refuses, fails or lacks the feature, the session goes on with its conversation.

| | Claude Code | OpenCode |
|---|---|---|
| Part | The hooks module `plugin/hooks/compact.js` | `export/opencode/lib/compact.js` |
| Starts it | `turn.complete`: runs the command `compact` when the main session ends with the pause line | `experimental.idle`: calls `ctx.session.compact` when the main session ends with the pause line and lists no background work |
| Says what to keep | `session.compact` | The session hook `compaction` |

- **Only for the main session.** A worker is never compacted by Bobbin, and neither is a session during a run, whose turns end without a pause line.
- **The line decides.** It must be the last line and say "Safe to compact". So the module needs no configuration, and `compact: false` switches the request off through the line.
- **What to keep.** In every session that used `/bobbin:go` or `/bobbin:run`, each compaction, also one that you or the host start, is asked to keep what git does not record: the change name, attempts and failure notes per story, held stories, the worker limit, the epic lock and its reason, the fix counter and the next command. Your own instructions stay. After a compaction during a run, the conductor reads the stories from the epic script again, and says which counts the summary lost.
- **Optional.** The guards stay command hooks and do not depend on the module. It reads and writes no files and uses no network. A Claude Code without hooks modules, such as 2.1.280, ignores it. The module cannot load `lib/pause.js`, so it has its own copy of the pattern and the list; a test checks that they agree.
- **OpenCode.** The hook remembers the message it already handled, because after a failed compaction it runs again for the same message. A host without `ctx.session.compact` or the hook `compaction` registers nothing, and the host check does not refuse a run for it.

Why not during a run: the counts of the run would depend on a summary. A state file for them was rejected.

Specs: [guided-flow](../openspec/specs/guided-flow/spec.md), [session-compaction](../openspec/specs/session-compaction/spec.md)

## 12. Lessons and reports

**Lessons.** When a run had friction, such as a failed attempt or a question, the conductor drafts short lessons about your repository. For example: "Start test servers on `PORT=0`; a fixed port made two stories fail in parallel." You add, edit or drop each one. The memo is `openspec/lessons.md`, which you commit. The next plan reads it.

A failed check that the worker fixes itself in the same attempt is not friction and gives no lesson.

Drafts wait in `.bobbin/lessons/` until you answer. They never block the archive.

**Reports.** `/bobbin:report <change>` shows attempts, models, tokens and time per story and for the run. Bobbin keeps no log. The numbers come from Claude Code's transcripts, `tasks.md` and git. The OpenCode package reads [its own host's sessions](#session-reports) instead.

- `--save` writes `bobbin-report.md` into the change folder. Save it before the archive, because the report needs `tasks.md` in its place. `/bobbin:go` does that at the [review step](#pause-points).
- Claude Code deletes old transcripts, after 30 days by default. The report then says what is missing.
- It shows tokens and no cost, because prices change.
- It shows how much context each step of the conductor re-reads. Above 50,000 tokens it suggests turning off plugins and MCP servers that the run does not need.

**What fills the context.** The report has one table that shows, for the workers and for the conductor, which tools and files fill their context. `/bobbin:report --all` prints only this table, over every session of the repository that started a Bobbin worker. It writes no file and takes no change name and no `--save`. A change report counts whole conductor sessions and the workers of the change, so the table fits its token tables. The [quick start](quick-start.md#what-the-report-tells-you) says what the user can do about each row; the report itself gives no advice.

| Column | Holds |
|---|---|
| Role | `worker` or `conductor` |
| Item | `starting context`, a tool (`read`, `search`, `edit`, `write`, `start worker`, `question`, `shell: <program>`, `Bobbin scripts`, or any other tool by its own name) or a file |
| Used | The calls of the tool or the reads of the file; for the starting context, the sessions |
| Failed | The failed calls; for a file, its failed reads, edits and writes; `-` for shell commands, Bobbin scripts and the starting context |
| Tokens each | The average of one use |
| Share of context | The part of the sum of the contexts of all model calls of the role |

- **Share.** A result of `n` characters counts `n / 4` tokens once for every later call that carried it, up to the next compaction. Four characters per token is a rough rule, so sizes of tools and files are estimates. The starting context is the context of the first call of a session and is exact; it counts once per call, never more than the context of that call.
- **Limits.** The starting context of each role is always shown. A tool or file is shown only with a share of 1% or more, or with three or more failures, at most five tools and five files per role. They are constants in `plugin/lib/context-use.js`.
- **Paths.** A path is relative to the main checkout. A file in a worktree is the same file as in the main checkout, and the planning files of all changes are joined, as `design.md of the change`. A file outside the repository, or in `.bobbin/` but not in a worktree, has no row; its reads still count in `read`.
- **Left out.** The parts of the starting context, which the sessions do not record; what the model writes, such as the text of an edit; files read through the shell; token totals and times over all runs; and a judgment whether a file was useful. A shell command shows its program only, never its arguments, and no result text is shown.
- **Both hosts.** One calculation (`plugin/lib/context-use.js`) and one layout serve Claude Code and OpenCode, with the same tool names. Each host reads its own sessions. In OpenCode a failed `patch` call counts for `edit` and for no file, because its input has no path field.

See the [sample reports](../README.md#sample-reports).

Specs: [lessons-learned](../openspec/specs/lessons-learned/spec.md), [run-report](../openspec/specs/run-report/spec.md)

## 13. Guards and their limits

```mermaid
flowchart LR
    subgraph wg["worker-guard (before a tool runs)"]
        a1["Worker calls git,<br/>an MCP tool or a skill"] --> a2{"allowed?"}
        a2 -->|yes| a3[runs]
        a2 -->|no| a4["blocked,<br/>with the reason"]
    end
    subgraph vg["verify-gate (when a worker stops)"]
        b1["Worker says done"] --> b2{"tests pass,<br/>tagged test added?"}
        b2 -->|yes| b3[may stop]
        b2 -->|no| b4["blocked,<br/>fix it"]
    end
    subgraph ag["archive-gate (when you type an archive prompt)"]
        c1["/openspec-archive-change"] --> c2{"stories ticked,<br/>no worktree left,<br/>epic merged?"}
        c2 -->|yes| c3[archive goes ahead]
        c2 -->|no| c4["blocked,<br/>problems listed"]
    end
```

| `worker-guard` checks | Allowed for workers | When `bobbin.yaml` cannot be read |
|---|---|---|
| Git in `Bash` | Commands that only read, `git restore`, `git checkout -- <files>` | Not affected; an error in the check itself lets the call pass |
| MCP tools | Only the entries in `mcp` | Blocked |
| Skills | Any skill except `bobbin:` skills; with `skills.worker`, only the listed ones | Blocked |

**These are guards, not a security boundary.** They stop honest mistakes, not a hostile agent. Known gaps:

- **Git:** the guard reads the text of `Bash` commands. It does not see git that runs through the `PowerShell` tool, a script, an alias, another program or a disguised command.
- **MCP:** it limits which tools a worker calls, not what a tool does.
- **Skills:** it does not check what a skill does. A skill can start its own subagent, and the guard does not check that subagent. To lower this risk, set `skills.worker: [...]` and list only skills that run without a subagent. `[]` allows none.
- **Planning skills:** a hook enforces the `skills.worker` list. No hook enforces `skills.planning`, because planning runs in your own session.
- **Archive:** `archive-gate` checks only archive prompts that you type. It does not see an archive that the model starts, or `openspec archive` in a terminal. `/bobbin:go` runs the same check itself.

The OpenCode package applies the `worker-guard` rules through [its permission hook](#worker-permissions), with a few limits of its own, and the `verify-gate` rules through [its idle hook](#verify-gate). It takes the `archive-gate` decision in [its prompt hook](#archive-gate), which replaces a blocked prompt instead of rejecting it.

We accept these gaps because workers need a shell and file tools to do their work. The real boundary is your own user account, plus the conductor's check of each story's diff against its `Paths`. Use Bobbin on your own machine.

Specs: [worker-guard](../openspec/specs/worker-guard/spec.md), [verify-gate](../openspec/specs/verify-gate/spec.md), [archive-gate](../openspec/specs/archive-gate/spec.md)

## 14. Why it is built this way

| Decision | Reason |
|---|---|
| No ticket store | `tasks.md` already holds the stories and their order. A second store must be installed and kept in step. |
| The conductor is your session | A subagent cannot ask you a question. |
| Bobbin creates the worktrees | Claude Code's own isolation starts from the default branch, not from the epic branch. |
| Tier 3 after every merge | A red branch is found at once, and the last merge is the likely cause. The price is time with a slow suite. |
| Tests carry the change name | Stories disappear after the archive. The change name keeps its meaning. |
| Compaction only at pause points | There git and files hold everything that the next step needs. |
| No review agent, no user-defined agents | Notes, models and test steps cover the need. |
| No import from Jira and others | You can do this with your own skill and pass the text to `/bobbin:go`. |

**Open limits**

- Parallel stories can collide on ports, databases or temp folders. Name shared resources in `notes`, or lower `max_workers`.
- A slow full suite holds up the run, because it runs after every merge.
- Most test runs so far were on Windows and in this repository.

## 15. Working on Bobbin

```text
node --test                          run all tests (no npm install needed)
claude --plugin-dir <clone>/plugin   load the plugin from a clone
claude plugin validate plugin        check the plugin
```

- Changes to Bobbin run with Bobbin. Follow the rules in [`openspec/config.yaml`](../openspec/config.yaml).
- Run a stable copy of the plugin, never the files a worker edits. Claude Code reads a plugin from a local marketplace in place, so an edit in `plugin/` changes the running plugin in the next session.
- `plugin/tested-versions.json` names the tested OpenSpec version and the minimum Node.js version.
- The reasons behind each past change are in its `design.md` under [`openspec/changes/archive/`](../openspec/changes/archive/).
- **CI.** CI runs on every pull request and on `master`. It runs all tests once on Linux, and on Windows and macOS only the tests that depend on the OS. It also packs the OpenCode package and loads it in a real OpenCode, with `.github/scripts/check-opencode-package.js`. Mark such a test in its name: `[windows]`, `[posix]` (Linux and macOS) or `[any-os]`; `[windows]` and `[posix]` tests must also skip themselves on the wrong OS.
- **Release.** To release, raise `version` in `plugin/.claude-plugin/plugin.json`, and the same version in the [OpenCode package](#publish-the-package). Merge to `master` and wait for CI to pass. Then make the tag `v<version>` and the release on GitHub by hand. Publishing the release also [publishes the OpenCode package](#publish-the-package). Claude Code users get the new version only after you raise `ref` in the marketplace, the last step there.

### Third-party tools

Before Bobbin uses, bundles or installs a third-party tool, check two things and add a row here.

**Data.** Does it collect anything, such as telemetry? How is that switched off? Setup offers to switch off what it can, and writes nothing without a yes. The privacy page names the rest.

**License.** The test depends on how the tool arrives:

- **Bundled into `plugin/`**: the license must allow us to ship it under MIT. Keep the license text next to the file.
- **An npm dependency of the [OpenCode package](#16-the-opencode-package)**: the same test as for a bundled file, for it and for everything it pulls in.
- **A separate program the user installs**: it must be free to use without constraints. Copyleft passes, because it limits what you redistribute, not your right to run the program. Source-available or field-of-use limited licenses do not pass.

A tool that fails either test does not go in on an agent's judgement. Ask.

| Tool | How Bobbin uses it | Data it collects | License |
|---|---|---|---|
| [OpenSpec](https://github.com/Fission-AI/OpenSpec) (`@fission-ai/openspec`) | Drives its CLI and skills; setup installs it with `npm install -g` | Anonymous usage data: command names and version, per its README. Off in CI. Setup offers `OPENSPEC_TELEMETRY=0` and `DO_NOT_TRACK=1`, and writes them only after a yes | MIT |
| [js-yaml](https://github.com/nodeca/js-yaml) | Bundled in `plugin/lib/vendor/js-yaml.js`, to read `bobbin.yaml` | None. A library that opens no connection | MIT, text in `plugin/lib/vendor/js-yaml.LICENSE` |
| git | Run as a program, for worktrees, branches and commits | None | GPLv2. Run only, never bundled, so copyleft does not reach Bobbin |
| Node.js | Runs every plugin script | None | MIT |
| [memsearch](https://github.com/zilliztech/memsearch) | Optional. The installer only names it; Bobbin never installs it | As a Claude Code plugin it stores memories locally (Milvus Lite, local ONNX embeddings) and summarizes with the host model. A remote service (Zilliz Cloud, OpenAI and other embedding APIs, reranking) is used only if the user configures one. No telemetry is stated | MIT |
| [Compound Engineering](https://github.com/EveryInc/compound-engineering-plugin) | Optional. The installer names it on Claude Code and setup on OpenCode; Bobbin never installs it | Its PRIVACY.md says the package holds no telemetry or analytics code and uploads nothing by itself. Data leaves through the host tool or an integration the user invokes (Context7, Proof) | MIT |
| [opencode-claude-memory](https://github.com/kuitos/opencode-claude-memory) | Optional. Setup on OpenCode only names it; Bobbin never installs it | Stores memories locally in the memory directory of Claude Code; its own state stays under `CLAUDE_CONFIG_DIR`. No telemetry is stated. Recall and extraction run through the model provider the user chose in OpenCode | MIT |
| [`@opencode/plugin`](https://github.com/anomalyco/opencode) 2.6.7 | The only npm dependency of the OpenCode package: its adapter uses the SDK's in-process host APIs | Bobbin adds no analytics or reporting. Installing the package creates npm download requests | MIT. The packages it pulls in, per the lockfile: MIT, Apache-2.0, ISC, BSD, BlueOak-1.0.0, 0BSD, CC0-1.0, CC-BY-3.0 (a data package) and one "AFL-2.1 OR BSD-3-Clause". |
| [OpenCode CLI](https://github.com/anomalyco/opencode) (`@opencode/cli`) 2.6.7 | The host of the OpenCode package, and the manual loading check | Its telemetry and model traffic are user settings, as with Claude Code. Bobbin does not change them | MIT |
| npm registry | The download of OpenSpec and of the OpenCode SDK | A download request | n/a |

Claude Code is the host, not a third party: the user chose it when they installed it. Its own telemetry and error reporting are the user's to configure.

The Claude plugin has no npm dependencies, so nothing but js-yaml ships inside it. The OpenCode package has one, the SDK. Keep it that way: a new dependency is a decision, not a convenience.

## 16. The OpenCode package

`export/opencode/` is the npm package `@bandii/bobbin` for OpenCode V2. The Claude plugin in `plugin/` stays the baseline. The export is built from it, and nothing in `plugin/` refers to the export.

| In `export/opencode/` | Holds |
|---|---|
| `package.json`, `package-lock.json` | The manifest, with the same version as the Claude plugin, and the pinned SDK |
| `index.ts` | The entrypoint, the only file that imports the SDK. It stays thin |
| `lib/` | The adapter logic, in CommonJS, so `node:test` runs it without an npm install |
| `commands/`, `skills/`, `agents/` | OpenCode's own prompts |
| `generated/` | A copy of `plugin/lib/`, `plugin/scripts/` and `plugin/tested-versions.json`, made when packing. Not in git. Never edit it |
| `tested-versions.json` | The tested `opencode` and SDK versions. OpenSpec and Node.js versions come from the plugin's file |

Its tests are in `test/export/`.

**Why a separate package.** Each host installs only its own parts. `plugin/` needs no `package.json` and no npm install. A change to shared code goes into `plugin/`, and packing copies it.

The tested versions are OpenCode and `@opencode/plugin` 2.6.7. OpenCode V1 is not supported. The package opens no network connection of its own; see [what leaves your machine](privacy-and-safety.md#the-opencode-package).

### Models and the host check

`bobbin.yaml` keeps its aliases, and the order `haiku`, `sonnet`, `opus`, `fable` still decides which is stronger. A top-level `opencode.models` map names the OpenCode models, directly by role:

```yaml
opencode:
  models:
    worker: anthropic/claude-sonnet-5-5#high
    escalator: anthropic/claude-opus-5-6#high
    fixer: anthropic/claude-opus-5-6#high
```

The keys may also be aliases, such as `sonnet` or `opus`. Each attempt takes the reference of its role (`worker`, `escalator` or `fixer`) first, and only without one the reference of its effective alias. So a role reference is global: it covers that role in every component, and the aliases that only this role uses need no mapping. Components cannot have their own map. A second selection per component was rejected as too much for what it gives.

A reference is `provider/model#variant`, split at the first `/` and the last `#`; the variant is optional. Matching aliases against model names was rejected, because names differ between providers.

**The host boundary.** `opencode` blocks belong to the OpenCode package. The shared validator of the plugin accepts the key, at the top level and in components, and ignores its contents, so Claude Code neither parses nor checks it. The package has its own config reader, `lib/config.js`, which runs the shared checks and then validates the block. The plugin holds no OpenCode model parser.

The conductor appends one line to each worker brief, `MODEL_ROLE: worker`, `MODEL_ROLE: escalator` or `MODEL_ROLE: fixer`. The [session report](#session-reports) reads it.

The tool `bobbin.host.check` (the model calls it `bobbin_host_check`) is the preflight of `/bobbin:setup`, `/bobbin:run` and the run step of `/bobbin:go`. It reads the host version, the two hooks, skills, MCP servers and models through the plugin API, and `bobbin.yaml` from the main checkout. It changes nothing, and it never switches the model of your session.

| Finding | Result |
|---|---|
| OpenCode older than the tested version, or the version is unreadable | The run stops |
| OpenCode newer than the tested version | A warning |
| The hook `experimental.idle` is not registered | The run stops |
| The permission hook `evaluate` is missing or not registered | The run stops |
| `bobbin.yaml` missing or not valid | The run stops |
| A role has no reference, and an alias that `models` gives it, at the top level or in a component, has no mapping | The run stops |
| The model or variant of a role or alias is not offered | The run stops |
| An MCP server of `mcp` is not connected | A warning |

A stop comes before any branch, worktree or worker. An alias needs no mapping when no role without a reference uses it. When a model fails later, at dispatch, the run asks you as for [any failure](#10-failures-and-questions).

The commands tell the model to call the check; no hook forces it. The conductor skill also checks the references and mappings before it starts. Whether OpenCode really starts each worker with the chosen model shows only live, so after every OpenCode upgrade run a story that escalates once and check the models of both child sessions.

### Worker permissions

The adapter registers the permission hook `evaluate` and applies the [`worker-guard` rules](#13-guards-and-their-limits) there, only for the agent `bobbin:bobbin-worker`. Your session and other agents are not restricted. The hook can only deny. It was chosen over tool hooks because it gets the agent, the action and a way to deny in one place.

| Action | What the guard checks | When the check itself fails |
|---|---|---|
| `shell` | Each command OpenCode reads out of the shell line, with the shared git rules | The call passes |
| `skill` | The skill ID: never a `bobbin:` skill, and with `skills.worker` only a listed one | Denied |
| An MCP tool | The `mcp` list | Denied |

`bobbin.yaml` comes from the main checkout, so a worker cannot loosen its own limits.

OpenCode names the action of an MCP tool `<server>_<tool>`. In both parts, every character other than a letter, a digit, `_` or `-` becomes `_`. The guard takes an action as an MCP tool when it starts with the name of an MCP server that OpenCode lists.

| `mcp` entry | Action | Result |
|---|---|---|
| `context7` | `context7_query-docs` | Allowed: every tool of the server |
| `github/get_file_contents` | `github_get_file_contents` | Allowed |
| `github/get_file_contents` | `github_create_issue` | Denied |
| `my.server/read.file` | `my_server_read_file` | Allowed |

Known limits, beside those of [section 13](#13-guards-and-their-limits):

- **MCP names can be ambiguous**, because `_` also separates server and tool. Server `a` with tool `b_c` and server `a_b` with tool `c` give the same action `a_b_c`. A server entry takes the longest server name that fits, so `a` does not allow the tools of `a_b`. A tool entry allows its action name, whichever server it comes from. Two servers whose names differ only in replaced characters, such as `a.b` and `a_b`, cannot be told apart.
- **MCP resources:** OpenCode's own tools that list and read MCP resources are not MCP tools, so the `mcp` list does not limit them.
- **Shell:** the guard sees the commands that OpenCode's parser reports. A command that the parser does not report is not checked.
- **A failed server list:** when OpenCode cannot list its MCP servers, every action with `_` in its name is denied, except `external_directory`.
- **The host check** refuses a run when this hook is not registered. It cannot tell whether OpenCode runs it.

### Setup

`/bobbin:setup` calls the tool `bobbin.host.setup` (`bobbin_host_setup`). It runs the shared `checkSetup` of the plugin and passes it OpenCode's own skill check, init command and permission rules, so no Claude Code folder or setting is read. The result adds the host check, the model mappings and the MCP servers. The tool changes nothing. It is an in-process tool, not a script, because skills, MCP servers and models come from the plugin API.

| Check | OpenCode |
|---|---|
| OpenSpec skills | OpenCode lists both `openspec-propose` and `openspec-archive-change` |
| Init command | `openspec init --tools opencode --scope global --no-animation --no-copilot-cloud` |
| Node.js | The version of the `node` command, not of the runtime that runs the plugin |
| MCP servers | The connected servers of OpenCode's registry |
| Permission rules | Ordered V2 objects: `edit` in `.bobbin/worktrees/`, `shell` for `cd`, `node`, `git` and the test programs, `external_directory` for the package folder, then the `mcp` and `skills` entries |

A rule counts as present when the last rule that matches it, in these files and in this order, allows it: `opencode.json` and `opencode.jsonc` in `$XDG_CONFIG_HOME/opencode` (or `~/.config/opencode`), then in the repository root, then in its `.opencode/`. Only their top-level `permissions` list is read. So rules under an agent, rules from other sources and OpenCode's built-in defaults are not counted, and a rule can show as missing although OpenCode allows the call. Setup writes none of these files.

### Verify gate

The adapter registers the session hook `experimental.idle`. OpenCode runs it before a session goes idle, and input that the hook admits runs in the same execution. So a blocked worker goes on before your session gets its result. The gate acts only on the agent `bobbin:bobbin-worker`, and takes the decision of the shared [verify gate](../openspec/specs/verify-gate/spec.md): the session ID is the key of the counter in `.bobbin/gate/`, and the text of the last assistant message holds the result block.

| When the worker finishes | The gate |
|---|---|
| The session still lists background work | Waits for the next idle |
| `RESULT: done` and every check passes | Lets the worker go idle |
| A check fails, or the result block is missing | Sends the reason to the same session, which goes on |
| `RESULT: blocked` or `failed` | Lets the worker go idle |
| The failed-verification budget is used up | Lets the worker go idle; the conductor counts the attempt as failed |
| The gate itself fails | Sends the error and counts it against the budget |

Two cases end the execution with an error instead, because the gate can neither check the work nor record a used-up budget: OpenCode cannot return the session, or the counter cannot be written or does not know the story after the budget is used up.

The hook was chosen over watching session events, which can race the notification of the parent, and over a receipt of verified results, which adds state and a second protocol.

The hook is registered only when OpenCode also offers the session calls `get`, `context` and `prompt`; otherwise the [host check](#models-and-the-host-check) refuses a run. A registration that succeeds does not prove that OpenCode runs the hook, so run the manual gate check after every OpenCode upgrade: a story with a failing test must send the failure back to its worker before your session gets a result.

### Archive gate

The adapter registers the session hook `prompt`, which OpenCode runs before it admits a prompt to a session. The hook has no way to reject a prompt. So the gate takes the shared [archive-gate](../openspec/specs/archive-gate/spec.md) decision and, when it blocks, **replaces** the prompt instead:

- the text becomes an ordinary instruction that lists the reasons and forbids archiving;
- the attached skill `openspec-archive-change` is removed, so the replacement cannot start the archive;
- the metadata marks the prompt as blocked by `archive-gate`.

Other attachments stay. An allowed prompt, and any other prompt, passes unchanged. When the check itself fails, the prompt is replaced too.

| The hook receives | For example | The change checked |
|---|---|---|
| The typed command | `/openspec-archive-change add-upload`, `/opsx/archive add-upload`, `/opsx:archive` or `/opsx-archive` | As in Claude Code |
| The text of OpenSpec's command file, which OpenCode puts in place of `/opsx-archive add-upload` | `Archive a completed change in the experimental workflow. …` | The one on its line `**Provided arguments**:` |
| Any text with the archive skill attached | `archive add-upload`, with `openspec-archive-change` | The active change that the text names; else as for a command without a name |

This is replacement, not a native rejection: your session still runs, and you see the instruction where your prompt was. The limits:

- An edited command file, or another command of your own that archives, is not recognized when its text does not begin like OpenSpec's.
- The hook sees prompts only. It does not see an archive that the model starts, a skill that it loads itself, or `openspec archive` in a terminal or in OpenCode's shell mode.
- A registration that succeeds does not prove that OpenCode runs the hook. After every OpenCode upgrade, submit an archive prompt for an unfinished change and check that nothing is archived.

### Session reports

In OpenCode, `/bobbin:report <change> [--save]` or `/bobbin:report --all` asks the model to call the tool `bobbin.host.report` (`bobbin_host_report`) and to show its output unchanged. The tool takes `change` or the Boolean `all`, exactly one of them. `/bobbin:go` calls the same tool at the [review step](#pause-points), and at the archive when no report is saved. The command does not answer without a model step, because clients such as an IDE do not show such a message.

`opencode run "/bobbin:report <change>"` sends the command as plain text. The [prompt hook](#archive-gate) replaces the text of every Bobbin command that arrives this way with the prompt of the command.

With `--save` it writes the same `bobbin-report.md` as in Claude Code. An unknown change lists the known ones, and an error is shown in place of the report.

The data comes from OpenCode's in-process session API. The adapter pages through `ctx.session.list`, keeps the sessions of the main checkout and its subfolders, and reads their messages with `ctx.session.context`. It reads no Claude Code transcript and never opens OpenCode's database: the API is the stable part for the tested version, and the storage is not. The calculations and the layout are the shared [run-report](../openspec/specs/run-report/spec.md) ones. For [what fills the context](#12-lessons-and-reports), it also takes the context of each model call, the compactions, and of each tool call the tool name, the program of a shell command, the file path, the size of the result and whether it failed. With `all` it reads the messages only of sessions that have a Bobbin worker as a child session, and of those workers.

| In the report | Comes from |
|---|---|
| Conductor sessions | A session with `/bobbin:run <change>`, with `epic.js start <change>`, or with `/bobbin:go <change>` and the conductor skill loaded |
| Workers and attempts | Child sessions of a conductor with the agent `bobbin:bobbin-worker`, and their `STORY:` and `RESULT:` lines |
| Failed verifications | The [markers](#the-verify-gate) of the verify gate with the ID of the worker's session |
| Models | The full reference of each attempt |
| Escalation | The `MODEL_ROLE` line of the worker brief: `escalator` ranks above `worker` and `fixer`, also when they use the same model. A session without the line falls back to the alias behind the reference, from `opencode.models` |
| Test runs, fix stories, questions | The `shell` calls of the scripts, the background notifications and the `question` calls |
| Times | The times of the messages and tool calls |

The token columns are input, output, reasoning, cache write and cache read, as OpenCode records them. OpenCode has one cache-write count, so no cache lifetime is shown. A count that no message records reads `missing`, not 0.

**Missing history.** When OpenCode returns no session of the run, the numbers from sessions read `missing`; state and the done count still come from `tasks.md` and git. The report names sessions it could not read, and compacted ones: OpenCode returns the messages since the last compaction only, so what happened before it is not counted.

Known limits:

- A compaction drops history for the report, also the one that Bobbin starts at a [pause point](#pause-points). So `/bobbin:go` saves the report before the review pause. A later `/bobbin:report` can show less than the saved file.
- When new stories are added to a finished change, the report saved after the second run does not hold the first run, if the session was compacted in between.
- A run in Claude Code does not show in an OpenCode report, and the reverse.
- In a session without `MODEL_ROLE` lines, two aliases that map to the same model count as the weaker one, so that escalation does not show. A model that only a role names has no alias there.
- The fixtures of the tests follow the message forms of OpenCode 2.6.7. Check a saved report against the host sessions after every OpenCode upgrade.

### Publish the package

The human decides: publishing the release on GitHub starts `.github/workflows/publish.yml`. No agent publishes a release, because a publication cannot be fully undone.

1. Raise the version in `plugin/.claude-plugin/plugin.json`, `export/opencode/package.json` and `export/opencode/package-lock.json`. A test fails when they differ.
2. Run `npm audit` in `export/opencode/`, and check the licenses when the SDK version changed.
3. Merge to `master` and wait for CI.
4. On GitHub, make a release with the new tag `v<version>`, for example `v0.2.0`, and publish it.
5. In [`bandii/claude-marketplace`](https://github.com/bandii/claude-marketplace), set the `ref` of `bobbin` to the new tag. Do this after step 4, because the tag must exist. Until then Claude Code users stay on the old version.

The workflow then does this:

| Job | Does | May publish |
|---|---|---|
| `package` | Compares the tag with the version, runs all tests, packs the package and loads it in a real OpenCode | No |
| `npmjs` | Publishes that file to npmjs | Yes, with trusted publishing |

- **No stored secret.** npmjs trusts the repository, the file name `publish.yml` and the environment `npm`. Do not rename them without changing the settings on npmjs.
- **Repeat a failed run.** Use "Re-run failed jobs". A version that npmjs already has is skipped.
- **The tag must match the version.** A release with another tag, such as `v.0.2.0`, publishes nothing.
- **A version such as `0.3.0-rc.1`** gets the npm tag `next`, so users do not get it by default.
