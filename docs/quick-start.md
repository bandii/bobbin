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

Bobbin runs in [Claude Code](#claude-code) and in [OpenCode](#opencode). Install it for the one you use.

### Claude Code

You need [Claude Code](https://code.claude.com/docs/en/setup), [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org/en/download) 22.20 or newer. In a terminal:

```text
claude plugin marketplace add https://github.com/bandii/claude-marketplace.git
claude plugin install bobbin@bandii
```

### OpenCode

You need [OpenCode](https://opencode.ai) 2.6.7, Git and Node.js 22.20 or newer. In a terminal:

```text
opencode plugin add @bandii/bobbin@latest
```

This installs [the package from npm](https://www.npmjs.com/package/@bandii/bobbin) and adds it to your global OpenCode configuration. Start a new OpenCode session. Bobbin registers:

| Kind | Names |
|---|---|
| Commands | `/bobbin:setup`, `/bobbin:go`, `/bobbin:run`, `/bobbin:report` |
| Skills | `bobbin:conductor`, `bobbin:planning`, `bobbin:bobbin-scan` |
| Agent | `bobbin:bobbin-worker`, a subagent for the stories |

It adds no primary agent. Your default agent and model stay as they are.

Next, do the [OpenCode setup](#opencode-setup). It replaces step 2 below. From [step 3](#3-start-a-change) on, the commands are the same as in Claude Code; [troubleshooting](#troubleshooting) says what differs.

### OpenCode setup

Start OpenCode in the root of your repository and run:

```text
/bobbin:setup
```

It checks OpenCode, Git, Node.js, OpenSpec and its skills, `bobbin.yaml`, the models, the MCP servers and the permission rules. On a host that Bobbin does not support it stops and changes nothing. Otherwise it asks before each change:

1. **OpenSpec.** It offers to install the CLI when it is missing. When the repository has no `openspec/` folder, or OpenCode lacks the skills `openspec-propose` or `openspec-archive-change`, it offers `openspec init --tools opencode --scope global --no-animation --no-copilot-cloud`. The skills go on your machine, not into the repository. If OpenCode does not show them yet, start a new session.
2. **`bobbin.yaml`.** It proposes the file and, in chat, a model for each role; see [OpenCode models](#opencode-models). Models go into the file only after you approve them.
3. **Permissions.** It shows the rules that are missing. It never writes OpenCode settings; see [OpenCode permissions](#opencode-permissions).
4. **Telemetry.** As in Claude Code, it offers to switch off the usage data of OpenSpec.

Commit `bobbin.yaml` and the `openspec/` folder.

### OpenCode permissions

Add the rules that setup shows to the `permissions` list in `opencode.json` or `opencode.jsonc`, in your repository or in your own OpenCode configuration. Keep their order and put them after your other rules: the last matching rule wins. They look like this, with one more `shell` rule for each program of your test commands:

```jsonc
{
  "permissions": [
    { "action": "edit", "resource": ".bobbin/worktrees/*", "effect": "allow" },
    { "action": "shell", "resource": "cd *", "effect": "allow" },
    { "action": "shell", "resource": "node *", "effect": "allow" },
    { "action": "shell", "resource": "git *", "effect": "allow" },
    { "action": "external_directory", "resource": "/absolute/path/to/bobbin/export/opencode/*", "effect": "allow" }
  ]
}
```

- `git *` does not let a worker commit: the [worker guard](design.md#worker-permissions) still denies git commands that write.
- For each entry of `mcp` in `bobbin.yaml` there is one rule, with the action `<server>_*` for a server or `<server>_<tool>` for one tool, and the resource `*`.
- For each skill of `skills` there is a rule with the action `skill` and the skill as resource. Add one yourself for each skill that your `notes` name.

**MCP servers.** Setup compares the `mcp` list with the servers that are connected in OpenCode. It warns about a listed server that is not connected, and names connected servers that workers may not use yet. An editor's own MCP server (JetBrains, VS Code and others) gives workers editing and refactoring tools: enable it in the editor, then add it with `opencode mcp add`.

**Updates.** Setup looks for no new Bobbin version. For an installed package run `opencode plugin check` and `opencode plugin update`. A clone you update with `git pull`, `npm ci` and `node scripts/prepack.js`.

### OpenCode models

Each attempt of a story has a role: `worker`, `escalator` (the stronger retry) or `fixer` (repairs a red branch). Name the OpenCode model of each role in `bobbin.yaml`:

```yaml
opencode:
  models:
    worker: anthropic/claude-sonnet-5-5#high
    escalator: anthropic/claude-opus-5-6#high
    fixer: anthropic/claude-opus-5-6#high
```

- A value is `provider/model`, with an optional `#variant`. Use models that your OpenCode offers; `opencode models` lists them.
- A role reference is global. It covers that role in every component, whatever alias a component sets under `models`. A component cannot have its own `opencode` block.
- The `models` map of `bobbin.yaml` stays what it is: the aliases `haiku`, `sonnet`, `opus` or `fable`, from weakest to strongest, that Claude Code uses.

**Alias fallback.** A role without a reference uses the model of its alias. So a map of aliases works too, and you can mix both:

```yaml
models: { worker: sonnet, escalator: opus, fixer: opus }   # the defaults
opencode:
  models:
    sonnet: anthropic/claude-sonnet-5-5#high
    opus: anthropic/claude-opus-5-6#high
```

For each attempt Bobbin takes, in this order:

1. the reference of the attempt's role;
2. otherwise the reference of the attempt's effective alias, the one that `models` and the components give this attempt.

Map only the aliases of the roles that have no reference, at the top level and in the components. The alias decides the strength, not the model behind it, so map `opus` to a stronger model than `sonnet`.

**Role lines.** Each worker brief ends with a line such as `MODEL_ROLE: escalator`. `/bobbin:report` reads it and marks a story as escalated when an `escalator` attempt follows a `worker` attempt, even when both use the same model. Sessions of older runs have no such line; there the report compares the aliases.

**Each host reads its own part.** Claude Code ignores the `opencode` blocks and does not check them. OpenCode checks them before a run.

`/bobbin:setup`, `/bobbin:run` and the run step of `/bobbin:go` check the host and the models first. A run stops before it creates a branch, worktree or worker when:

| The check says | Do |
|---|---|
| OpenCode is older than 2.6.7 | Update OpenCode. A newer, untested version only warns |
| the hook `experimental.idle` is not registered | The verify gate cannot run on this host, so Bobbin does not start |
| the hook `permission.evaluate` is not registered | The worker guard cannot run on this host, so Bobbin does not start |
| a role has no reference and its alias has no mapping | Add the role or the alias under `opencode.models` |
| OpenCode does not offer a model or variant | Correct the reference, or connect the provider in OpenCode |
| `bobbin.yaml` is missing or not valid | Run `/bobbin:setup`, or fix the listed lines |

### OpenCode from a clone

Use a clone to try a version that is not released yet:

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

Then start a new OpenCode session.

### The installer, from a clone

Instead of the commands above, for either host, you can clone the repository and run the installer. It checks Git, Node.js, npm, OpenSpec and, for each host you select, the host, the OpenSpec skills and Bobbin. It shows each command and asks before it runs it.

```text
git clone https://github.com/bandii/bobbin.git
cd bobbin
sh install/install.sh --host claude
```

On Windows run `powershell -ExecutionPolicy Bypass -File install\install.ps1 --host claude`.

| Option | Does |
|---|---|
| `--host claude` | Claude Code. This is the default, so you can leave it out |
| `--host opencode` | OpenCode |
| `--host both` | both: the common items are checked once, and each host gets its own result |
| `--check` | only reports; installs and changes nothing |
| `--yes` | installs what is missing without asking |

The installer installs no host. When a selected host is missing, it says where to get it and stops. It writes no settings of Claude Code or OpenCode: Bobbin is added with `claude plugin` or with `opencode plugin add @bandii/bobbin@<version>`, where the version is that of your clone.

When npm does not offer that version, for example because your clone is newer than the last release, the command fails and the installer says so. Then load Bobbin [from a clone](#opencode-from-a-clone); the installer can report it as missing even when you have done that.

You can run the installer again at any time: what is ready stays as it is, and only missing items are offered. After a `git pull` it offers the new version of the OpenCode package when an older one is installed. It does not update the Claude Code plugin.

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

Bobbin asks no question here. It ends with a line such as:

```text
Safe to compact: the plan is written. Continue with /bobbin:go add-csv-export
```

Commit the folder. Then type `/bobbin:go add-csv-export` again, in the same session or in a new one.

### Compaction

Bobbin compacts your session at two pause points, so that the next step has room: after the plan is written, and when the branch is ready for your review. It uses the host's own compaction and does not ask you. It never starts one during a run.

- **Switch it off** with `compact: false` in `bobbin.yaml`. The last line is then only `Continue with /bobbin:go add-csv-export`. Compactions that you or the host start are not changed.
- **No compaction?** A Claude Code without hooks modules, such as 2.1.280, or an organization that blocks them, does not compact. Everything else works, and the last line still names the command. Compact by hand if you like.
- **A new session is usually cheaper** after a long break, because the host's cache has expired by then. Open one and type the same command.

## 5. Let it run

Bobbin builds the stories and merges them into the branch `bobbin/<change>`. Your own checkout stays as it is. When a story fails after all attempts, Bobbin asks you what to do.

Interrupted? Type `/bobbin:go <change>`. It reads OpenSpec, `tasks.md` and git, and continues where it stopped.

| What happens | What you do | What is lost |
|---|---|---|
| Usage limit during the run | Type `/bobbin:go <change>` after the reset | Nothing in the same session; the attempt counts in a new one |
| Machine off, or session closed, during the run | Type `/bobbin:go <change>` in the old or a new session | The same. Bobbin shows you leftover worktrees |
| Any of these during a compaction | Type `/bobbin:go <change>` | Nothing; the conversation is still long |
| Any of these after a pause point | Type `/bobbin:go <change>` | Nothing |

## 6. Review and archive

When all stories are merged, Bobbin saves the report into the change folder without asking, says that the branch is ready for review and ends with `Safe to compact: the epic is ready for review. Continue with /bobbin:go <change>`.

1. Review the branch `bobbin/<change>` and merge it, for example with a pull request. Update your local main branch.
2. Type `/bobbin:go <change>` again. Before the merge it only points you to the branch.
3. Bobbin archives the change and cleans up. It keeps the saved report, and offers to save one only when there is none.
4. Commit the result, with the report.

## Step by step instead of `/bobbin:go`

```text
/openspec-propose add CSV export for orders
/bobbin:run add-csv-export                 add "sequential" or a number to limit the workers
/bobbin:report add-csv-export --save
/openspec-archive-change add-csv-export
```

## What the report tells you

`/bobbin:report <change>` has a table "What fills the context". It shows what the workers and the conductor read again with each call to the model. For a larger sample, run:

```text
/bobbin:report --all
```

It covers every session of your repository that started a Bobbin worker, and names the number of workers, changes and sessions and the first and last date. It writes no file, and takes no change name and no `--save`.

Each row is one item of one role, the worker or the conductor:

| Item | Means |
|---|---|
| `starting context` | What a session holds at its first call to the model, before it does anything, such as instructions and tool descriptions. Always the first row of a role |
| `read`, `search`, `edit`, `write`, `start worker`, `question` | The results of these tools |
| `shell: <program>` | The results of shell commands that start this program, such as `shell: npm`. Arguments are not shown |
| `Bobbin scripts` | The results of Bobbin's own scripts |
| Another name | The results of another tool, such as one of an MCP server |
| A path, such as `src/config.js` | The reads of this file. It is part of the row `read` |
| `design.md of the change`, and so on | The reads of this planning file, over all changes |

| Column | Means |
|---|---|
| Used | How often the tool ran or the file was read. For the starting context, the number of sessions |
| Failed | How often a call failed. For a file, its failed reads, edits and writes. `-` for shell commands, because a failing test is a normal step |
| Tokens each | The average size of one use. For tools and files it is an estimate |
| Share of context | The part of all context of this role. A result counts again for each later call that still carried it, until the session is compacted |

The table shows a tool or file only when its share is 1% or more, or when it failed three or more times, and at most five tools and five files per role. So the shares do not add up to 100%.

Most tokens are cache reads, which cost less than new input. So a large share is not the same share of your bill.

| You see | You can |
|---|---|
| A large starting context | Turn off plugins and MCP servers that the project does not need. Shorten `CLAUDE.md` or `AGENTS.md` |
| A project file with a large share | Split it, or put its key facts into the `notes` of the component |
| `design.md of the change` with a large share | Write shorter designs, or smaller changes |
| `search` with a large share | Say in the `notes` where things are |
| Your test program with a large share | Use a reporter that prints only failures |
| Many failures on one file | Split or simplify the file |
| Only the starting context | Nothing else is worth your time |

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
Sign: the worker's session receives `verify-gate (failed check 1 of 3)` with a failing step or a missing test tag.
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
