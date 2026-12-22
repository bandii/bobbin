# Bobbin

A lightweight Claude Code plugin that runs [OpenSpec](https://openspec.dev/) changes with stricter rules: parallel workers in git worktrees, tiered test gates, serialized merges, retries with fallback to a stronger model, and a report with the numbers.

No own CLI, server or ticket store: the OpenSpec change is the plan, git is the history.

```text
/bobbin:setup              prepare the repo
/bobbin:go [change|text]   do the next step: propose, run, archive
/bobbin:run <change>       build, verify and merge the stories
/bobbin:report <change>    attempts, models, tokens, time
```

## Install

Runs on Windows, macOS and Linux. You need Claude Code; the installer checks and installs the rest (Git, Node.js 22.20+, OpenSpec and the plugin):

```text
install/install.ps1        Windows
sh install/install.sh      macOS, Linux
```

If PowerShell blocks the script, run `powershell -ExecutionPolicy Bypass -File install\install.ps1`. Add `--check` to only report, or `--yes` to install without asking.

The installer adds this clone as the Claude Code marketplace `bobbin` and installs the plugin `bobbin@bobbin` (by hand: `claude plugin marketplace add <path to this clone>`, then `claude plugin install bobbin@bobbin`). Claude Code reads a plugin from a local marketplace in place, so the installed plugin is the `plugin/` folder of this clone.

The installer also lists two optional companions, memsearch and Compound Engineering, and does not install them. See the [Compound Engineering example](docs/examples/compound-engineering.md).

Then run `/bobbin:setup` in your repository.

**Status:** version 0.1.0 is the bootstrap. The plugin installs and loads. The three hooks (`verify-gate`, `worker-guard`, `archive-gate`) and the worker agent are implemented, and so is the tier script (`plugin/scripts/tier.js`), which runs the component and full test tiers for the conductor. The planning skill and its script (`plugin/scripts/stories.js`) are implemented too. `/bobbin:run` and the conductor skill are implemented, together with the epic script (`plugin/scripts/epic.js`) that does their git steps. `/bobbin:report` is implemented (`plugin/scripts/report.js`). The `bobbin-scan` skill and its script (`plugin/scripts/scan.js`) are implemented, which propose and write `bobbin.yaml`. `/bobbin:setup` is still a placeholder that says which spec will implement it, and `/bobbin:go` does not exist yet.

## Notes for the agents

`notes` in `bobbin.yaml` holds guidance for the agents. It has three roles:

- `overall:` goes to every agent: the planning step, the conductor and the workers.
- `worker:` goes to the workers only.
- `conductor:` goes to the conductor only.

A note is a text, or a pointer `{ file: <path> }` to a longer file. Writing `notes: "text"` is the short form and means `overall`. A note may name a skill or a file, for example "When a test fails, use the skill my-plugin:debug." A note is guidance, not a guard: an agent can miss it, and it never lifts Bobbin's rules. Anything that must pass belongs in the verify steps.

```yaml
notes:
  overall: "Plain Node.js, no npm dependencies."
  worker: "When a test fails and the cause is not clear, use the skill my-plugin:debug."
  conductor:
    file: docs/prompts/conductor.md
```

## Lessons learned

When a run had friction (failed attempts, escalations, held stories, questions), the conductor drafts short lessons about your repository. The memo is `openspec/lessons.md`. The planning step and OpenSpec's skills read it, so the same mistake does not cost another round. Setup adds the config rule that points OpenSpec to it.

The human approves every line. Each lesson is first parked in `.bobbin/lessons/<change>.md`, then the conductor asks: add, drop, or edit. Headless runs (`claude -p`) cannot ask, so they leave the lines parked and list them in the summary. The next interactive run asks about them. `/bobbin:go` asks about parked lines before the report and the archive. A parked file never blocks the archive. Commit `openspec/lessons.md` yourself.

## Guards, not a security boundary

Bobbin's hooks run inside your Claude Code session and check what agents do. They catch mistakes. They do not contain a hostile agent:

- **`worker-guard`** lets a worker run only read-only git commands (`status`, `diff`, `log`, `show`, `blame`, `grep`, `ls-files`, `rev-parse`, ...), plus `git restore` and `git checkout -- <files>`. Every other git command is blocked, including `commit`, `push`, `fetch`, `stash`, `checkout <branch>`, `branch <name>` and a subcommand it cannot read (`git $CMD`), and so is `git -c`, which can start other programs. It reads the command text, including `cd x && ...`, `bash -c "..."` and `$(...)`. It cannot stop git run through another program, a script file or an alias.
- **`worker-guard` and MCP tools.** A worker may call only the MCP servers and tools listed under `mcp` in `bobbin.yaml` (read from the main checkout). Any other MCP call is blocked, and the reason tells the worker to finish with `RESULT: blocked`. This check fails closed: if `bobbin.yaml` cannot be read or is invalid, the call is blocked (the git check above fails open). It limits which tools are called, not what they do. Bobbin never edits Claude Code settings: you add the permission rules and the MCP servers yourself, and `/bobbin:setup` shows you the rules.
- **`worker-guard` and skills.** Without a `skills.worker` list, a worker may call any skill except `bobbin:` skills; your notes say which skills to use. `skills: { worker: [...] }` limits the workers to the listed skills, and `skills: { worker: [] }` allows none. `bobbin:` skills can never be listed. Like the MCP check, this check fails closed: if `bobbin.yaml` cannot be read or the skill name is missing, the call is blocked. The `skills.planning` list only tells the planning step which skills to use; it is not enforced, because planning runs in your own session. You add the `Skill(<name>)` permission rules yourself, one for each skill that a note or a list names. See [the Compound Engineering example](docs/examples/compound-engineering.md).
- **`archive-gate`** treats every change as a Bobbin change. It blocks an archive while the change has no `tasks.md` or no valid stories, a story is unticked, a story or fix-story worktree is left over, or `bobbin/<change>` is not merged. For an epic branch merged by squash, it tells you to remove the epic worktree and delete the branch. It checks only archive prompts you type (`/openspec-archive-change <change>`, `/opsx:archive <change>`). If the model starts the archive skill on its own, or someone runs `openspec archive` directly, the gate does not see it.

**Known gaps, on purpose.** Workers need a shell to run tests and builds, and they need file tools to write code, so Bobbin does not take those away. That leaves holes a hook cannot close:

- `worker-guard` reads only `Bash` command text. A worker's other shell tool, `PowerShell`, is not checked, so git written through it is not stopped.
- Git can be run through a script file, an alias or another program, and disguised commands such as `Invoke-Expression "git commit"` are not caught.
- The `mcp` list limits which MCP tools a worker calls, not what an allowed tool does.
- The `skills.worker` list limits which skills a worker calls, not what they do. A skill that runs in its own subagent (`context: fork`, or one that starts subagents) is not checked by the guard, because that subagent has another agent type. Without a list this gap is wider, because any skill may run. For a repository with many plugins, set `skills.worker` and list only skills that run inline for workers. A worker has no `Agent` tool, which closes the common path.
- Workers also inherit Claude Code tools that cannot change git or files (for example `ListAgents`, `SendMessage`, the `Cron*` tools).

That is why Bobbin has guards and not strict limits. They stop honest mistakes cheaply. The real boundary is your own account on your own machine, and the conductor's check of each story's diff against its allowed paths before it merges.

## Develop

```text
node --test                          run all tests (Node.js built-ins only, no npm install)
claude --plugin-dir <clone>/plugin   load the plugin without installing it
claude plugin validate plugin        check the plugin manifest and parts
```

## Docs

- [Quick start](docs/quick-start.md): main ideas and a worked example
- [Design](docs/design.md): the full design and the reasons behind it
- [Specs](openspec/specs/): the requirements
