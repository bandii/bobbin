# Quick start

You describe a change. Bobbin plans it, builds it and tests it. You decide at the dark steps.

```mermaid
flowchart LR
    idea(["Your idea"]) --> plan["Plan<br/>stories"]
    plan --> commit["Commit<br/>the plan"]
    commit --> run["Build, test,<br/>merge stories"]
    run --> review["Review and<br/>merge the branch"]
    review --> archive["Report<br/>and archive"]
    archive --> commit2["Commit<br/>the archive"]

    classDef you fill:#334155,color:#fff,stroke:#334155
    class commit,review,commit2 you
```

Inside the run, each story has its own worker and its own folder:

```mermaid
flowchart LR
    s1["Story 1<br/>worker"] --> t{"Tests pass?"}
    s2["Story 2<br/>worker"] --> t
    t -->|yes| epic["Branch<br/>bobbin/&lt;change&gt;"]
    t -->|no| retry["Retry, then a<br/>stronger model,<br/>then ask you"]
```

## 1. Install

You need [Claude Code](https://code.claude.com/docs/en/setup), [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org/en/download) 22.20 or newer. In a terminal:

```text
claude plugin marketplace add bandii/bobbin
claude plugin install bobbin@bobbin
```

### OpenCode from a clone

Support for [OpenCode](https://opencode.ai) V2 is not finished: the [verify gate](design.md#verify-gate), the [archive gate](design.md#archive-gate) and the [report](design.md#session-reports) are not yet proven on a real host. So do not rely on it for real work. The steps below this section are for Claude Code, except where [troubleshooting](#troubleshooting) names OpenCode.

You need OpenCode 2.6.7, Git and Node.js 22.20 or newer. The package is not published yet, so load it from a clone:

```text
git clone https://github.com/bandii/bobbin.git
cd bobbin/export/opencode
npm ci
node scripts/prepack.js
```

`npm ci` downloads the OpenCode plugin SDK from the npm registry. `prepack.js` copies the shared code of the plugin into `generated/`. Run both again after each `git pull`.

Then add the folder to `.opencode/opencode.jsonc` in your repository, with its absolute path:

```jsonc
{
  "plugins": ["/absolute/path/to/bobbin/export/opencode"]
}
```

Start a new OpenCode session. Bobbin registers:

| Kind | Names |
|---|---|
| Commands | `/bobbin:setup`, `/bobbin:go`, `/bobbin:run`, `/bobbin:report` |
| Skills | `bobbin:conductor`, `bobbin:planning`, `bobbin:bobbin-scan` |
| Agent | `bobbin:bobbin-worker`, a subagent for the stories |

It adds no primary agent. Your default agent and model stay as they are.

### OpenCode models

`bobbin.yaml` names models by alias: `haiku`, `sonnet`, `opus` or `fable`, from weakest to strongest. OpenCode needs to know which model each alias means. Add the map to `bobbin.yaml`:

```yaml
models: { worker: sonnet, escalator: opus, fixer: opus }   # the defaults
opencode:
  models:
    sonnet: anthropic/claude-sonnet-5-5#high
    opus: anthropic/claude-opus-5-6#high
```

- A value is `provider/model`, with an optional `#variant`. Use models that your OpenCode offers; `opencode models` lists them.
- Map only the aliases that `models` uses, at the top level and in the components. With the defaults these are `sonnet` and `opus`.
- The alias decides the strength, not the model behind it. So map `opus` to a stronger model than `sonnet`.
- Claude Code ignores the map.

`/bobbin:setup`, `/bobbin:run` and the run step of `/bobbin:go` check the host and the map first. A run stops before it creates a branch, worktree or worker when:

| The check says | Do |
|---|---|
| OpenCode is older than 2.6.7 | Update OpenCode. A newer, untested version only warns |
| the hook `experimental.idle` is not registered | The verify gate cannot run on this host, so Bobbin does not start |
| an alias has no mapping | Add it under `opencode.models` |
| OpenCode does not offer a model or variant | Correct the reference, or connect the provider in OpenCode |
| `bobbin.yaml` is missing or not valid | Run `/bobbin:setup`, or fix the listed lines |

## 2. Set up your repository

Open Claude Code in the repository and run:

```text
/bobbin:setup
```

Setup asks before each change. Do these four things:

1. Agree to install OpenSpec if it is missing.
2. Check the proposed `bobbin.yaml`. It names the parts of your repository and the commands that test them.
3. Copy the permission rules it shows into `.claude/settings.json`. Without them, Claude Code asks you about every worker command.
4. Answer the telemetry question. Setup offers to set `OPENSPEC_TELEMETRY=0` and `DO_NOT_TRACK=1`, which stop OpenSpec from sending usage data. Let it write them, write them yourself, or skip; see [privacy and safety](privacy-and-safety.md#switch-telemetry-off).

Commit `bobbin.yaml` and the `openspec/` folder.

## 3. Start a change

```text
/bobbin:go add CSV export for orders
```

A file works too: `/bobbin:go docs/export.md`. Bobbin writes the plan to `openspec/changes/<change>/`.

## 4. Commit the plan

Read the plan, above all `tasks.md`. Each `##` group is one story:

```markdown
## 1. Export endpoint
Story: endpoint
Paths: src/Api/Export/**, test/Api/Export/**

- [ ] 1.1 Add GET /orders/export returning CSV; verify with an API test
```

Commit the folder. Then choose "continue here", or open a fresh session and run `/bobbin:go` again. A fresh session is better for a large change.

## 5. Let it run

Bobbin builds the stories and merges them into the branch `bobbin/<change>`. Your own checkout stays as it is. When a story fails after all attempts, Bobbin asks you what to do.

Interrupted? Run `/bobbin:go` again. It continues where it stopped.

## 6. Review and archive

1. Review the branch `bobbin/<change>` and merge it, for example with a pull request. Update your local main branch.
2. Tell Bobbin that you merged it, or run `/bobbin:go` again.
3. Bobbin offers to save the report, archives the change and cleans up.
4. Commit the result.

## Step by step instead of `/bobbin:go`

```text
/openspec-propose add CSV export for orders
/bobbin:run add-csv-export                 add "sequential" or a number to limit the workers
/bobbin:report add-csv-export --save
/openspec-archive-change add-csv-export
```

## Troubleshooting

**Node.js or OpenSpec is missing.**
Sign: a hook or command fails because `node` is not found, or `/bobbin:setup` shows `node` or `openspec` as `missing`.
Do: install Node.js 22.20 or newer from [nodejs.org](https://nodejs.org/en/download). Then open a new session and run `/bobbin:setup`; it offers to install OpenSpec.

**The stories are not valid.**
Sign: Bobbin lists errors such as `Group ... has no "Paths:" line`.
Do: run `/bobbin:go <change>` and accept the planning step, or add the `Story:` and `Paths:` lines in `tasks.md` yourself. Then commit the change folder.

**A worker asks for permission on each command.**
Sign: Claude Code prompts for `git`, `node` or your test program, or denies it.
Do: run `/bobbin:setup` and copy the missing rules into `.claude/settings.json`. Start a new session.

**A story is held after failed attempts.**
Sign: Bobbin names the story, the failed stage and the attempts, and asks what to do.
Do: choose "Retry" with a note that helps, edit or split the story, fix the spec, skip it or stop. After a stop, `/bobbin:run <change>` resumes.

**The archive is blocked.**
Sign: `archive-gate: change "<change>" is not finished by its Bobbin run, so it cannot be archived yet`, followed by the problems.
Do: fix what it lists, such as unticked tasks, a leftover worktree or an unmerged branch `bobbin/<change>`. `/bobbin:go <change>` leads you through it, also after a squash merge.

**The report shows `missing`.**
Sign: numbers in `/bobbin:report` read `missing`.
Do: nothing can restore them. Claude Code deletes old session files, after 30 days by default. Save reports early with `/bobbin:report <change> --save`, and run it in the repository where the run happened.

In OpenCode the report reads only the sessions that OpenCode still returns, and only of the host where you ask: a run in Claude Code does not show in an OpenCode report, and the reverse. A count that reads `missing` in a token table was not recorded by the model provider. See [session reports](design.md#session-reports).

**An OpenCode worker goes on after it said it is done.**
Sign: the worker's session receives `verify-gate (failed check 1 of 4)` with a failing step or a missing test tag.
Do: nothing. The worker fixes it, or the gate tells it after the last check to finish with `RESULT: failed`, and the run counts the attempt as failed. `retries.max_failed_verifications` in `bobbin.yaml` sets the number of checks.

**The OpenCode verify gate itself fails.**
Sign: the worker's session receives `verify-gate failed and blocks to be safe`, followed by an error.
Do: fix what the error names, such as a `.bobbin/` folder that cannot be written. Each such error counts as a failed check.

**`opencode run` stops at a question.**
Sign: a headless run, such as `opencode run "/bobbin:run add-csv-export"`, ends with a summary: the story, the stage, the reason and how to resume. Nobody can answer there, so it starts no further attempts.
Do: start OpenCode in the repository and run `/bobbin:run add-csv-export` there, then answer the question. The branch, the worktrees and the parked lessons are kept.

Still stuck? Open an issue on the [issue page](https://github.com/bandii/bobbin/issues).

## Next

- [Settings in `bobbin.yaml`](design.md#5-bobbinyaml): models, retries, notes, MCP servers and skills
- [How a run works](design.md#7-a-run)
- [What the guards do not catch](design.md#13-guards-and-their-limits)
