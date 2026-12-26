# Privacy and safety

## In short

- Bobbin's own code opens no network connection. It collects no data and sends none.
- **No telemetry, and no third party.** Bobbin's own code has no analytics, no usage counter, no crash reporter and no update check. Nothing goes to the author or to any third party, in any build, with or without a setting. Your prompts and code go to Anthropic, as in every Claude Code session. The only third party that collects usage data is OpenSpec, which Bobbin drives; `/bobbin:setup` offers to switch that off and writes nothing unless you say yes. The only third party Bobbin opens a channel to is an MCP server you list yourself in `bobbin.yaml`. See [what leaves your machine](#what-leaves-your-machine).
- It works with git and files on your machine. It never pushes.
- It runs your test commands with your own user rights.
- `/bobbin:report` reads the saved Claude Code sessions of your project. In the [OpenCode package](#the-opencode-package) it reads that host's sessions.
- Its guards catch honest mistakes. They are not a security boundary.

## What Bobbin reads

- **Your repository and git history**, to plan, build and check stories.
- **Three hooks** see some of what happens in Claude Code, in every repository while the plugin is enabled:

| Hook | What it sees |
|---|---|
| `archive-gate.js` | Each prompt you type. It only checks whether it is an OpenSpec archive command, and stores nothing |
| `worker-guard.js` | Each `Bash`, MCP and `Skill` call. It leaves at once when the caller is not a Bobbin worker, and stores nothing |
| `verify-gate.js` | The last message of each subagent that stops. It leaves at once when it is not a Bobbin worker. For a worker it keeps failed checks in `.bobbin/` |

- **One hooks module**, `compact.js`, where Claude Code supports it. It sees the last answer of each turn, to find the pause line of `/bobbin:go`, and the messages of a session that is being compacted, to tell whether it used Bobbin. It stores nothing, reads and writes no files and uses no network.

- **Saved sessions.** `/bobbin:report` (also when `/bobbin:go` starts it) opens every session file of this project in `~/.claude/projects` (or `$CLAUDE_CONFIG_DIR/projects`) to find the runs of the change, or with `--all` every run. It takes times, token counts, model names, story names, results, test run outcomes and the number of questions. For the table of [what fills the context](quick-start.md#what-the-report-tells-you) it also takes tool names, program names of shell commands, file paths and the size of tool results. It shows tool names, program names, file paths inside the repository and sizes computed from the tool results, but no arguments of a command or tool call and no contents of files or results. It shows no text of your conversation. A saved report that you commit holds these names and paths. The script sends nothing. The report is printed in your Claude Code session, so the model sees it like any command output.
- **Claude Code settings.** `/bobbin:setup` reads your allow rules to show which are missing. It never writes settings. It also looks for installed OpenSpec skills, including those in your home folder.

## What Bobbin writes

- Branches, commits and worktrees in git, for the stories and for the branch `bobbin/<change>`. You merge that branch yourself.
- `.bobbin/`, scratch data that git ignores.
- Ticks in `tasks.md`. Planning and re-planning can also edit the files of a change.
- After a question to you: `bobbin.yaml`, `openspec/config.yaml` and `openspec/lessons.md`.
- `bobbin-report.md` in the change folder, with `--save`. `/bobbin:go` also saves it without a question when the branch is ready for your review.
- **Outside the repository, and only after your yes in setup:** the telemetry opt-out. Either a marked block in the startup file you pick, or two variables in your Windows user environment. This is the only thing Bobbin writes outside your repository and `~/.claude`. See [switch telemetry off](#switch-telemetry-off).

Workers edit files in their own worktree. OpenSpec, which Bobbin uses, writes its change folders and, at setup, its skills on your machine.

## What Bobbin runs

- `git` and `node`. Your git hooks run as usual.
- The commands in `bobbin.yaml`, with your own rights. The scan in setup also tries the proposed test commands, and names each one first.
- `openspec`, and after your yes in setup `npm install -g @fission-ai/openspec` and `openspec init`.
- On Windows, `setx`, only when you accept the telemetry opt-out in setup.

Workers are Claude Code agents. They can run other shell commands as far as your permission rules allow.

## What leaves your machine

Nothing goes out through Bobbin's own code: it has no address to send to. What it does run is `git` on your own repository, `node`, `openspec`, and the commands in your `bobbin.yaml`.

This is checked, not only promised. Two tests in `test/packaging/publishing-info.test.js` search every shipped file in `plugin/` and `install/` and fail the build on a network module (`http`, `https`, `http2`, `net`, `tls`, `dgram`, `dns`), a `fetch` or `WebSocket` call, or a call to `curl`, `wget`, `Invoke-WebRequest` or a `git` command that reaches a remote. The bundled `js-yaml` and the skill and command files are checked too. The Claude plugin has no npm dependencies, so there is no third-party code in it that could send anything. These are text searches, so they catch an honest mistake, not someone determined to hide a call. The [OpenCode package](#the-opencode-package) has its own boundary.

### Anthropic

Bobbin is a Claude Code plugin, so Anthropic is not a third party here: it is the service you already chose when you installed Claude Code. **Claude Code** sends your prompts and code to the model, as in every session, and the workers Bobbin starts are such sessions. Bobbin's instructions, its conductor prompts and its script output go into those sessions like any plugin's. Bobbin's own code sends nothing anywhere. Its own telemetry and error reporting are yours to configure in [its data policies](https://code.claude.com/docs/en/data-usage) and [environment variables](https://code.claude.com/docs/en/env-vars); Bobbin never writes your Claude Code settings.

At the pause points of `/bobbin:go`, Bobbin starts the host's own compaction. That sends the conversation to the model you already use, to be summarized, and it counts as usage like any request. `compact: false` in `bobbin.yaml` switches it off.

### Third parties

This is the short list, and Bobbin keeps it short on purpose.

| Who | What goes out | How to stop it |
|---|---|---|
| **OpenSpec** (Fission AI), which Bobbin drives | Anonymous usage data. Per [its README](https://github.com/Fission-AI/OpenSpec): command names and version, no arguments, paths or file content, and off in CI | `OPENSPEC_TELEMETRY=0` or `DO_NOT_TRACK=1`. `/bobbin:setup` offers to set both for you: see [switch telemetry off](#switch-telemetry-off) |
| **MCP servers you list** under `mcp:` in `bobbin.yaml` | Whatever a worker passes them: code, file content, tool calls. This is the one third-party channel Bobbin opens on purpose | Remove them from the list; a worker may call no server that is not listed. The same goes for skills you allow under `skills.worker` |
| **npm registry**, when you install OpenSpec | A download request, as with any `npm install -g` | Nothing to stop: this is only how OpenSpec arrives |
| **GitHub**, when `claude plugin` fetches [the marketplace](https://github.com/bandii/claude-marketplace) and Bobbin | A download request. Claude Code does this, not Bobbin. The installer script runs the same `claude plugin` commands as the quick start | Nothing to stop: this is only how Bobbin arrives |
| **Your own test commands** and git hooks, which Bobbin runs | Whatever they do. Bobbin does not inspect them | You own these commands and `bobbin.yaml` |

#### Switch telemetry off

These are the variables that switch off what the tools around Bobbin collect. Bobbin does not set them behind your back, in a hook or anywhere else.

| Variable | Set it to | What it does |
|---|---|---|
| `OPENSPEC_TELEMETRY` | `0` | OpenSpec sends no usage data. Its own documented switch |
| `DO_NOT_TRACK` | `1` | The [cross-tool convention](https://donottrack.sh/): asks any tool that honors it to collect nothing. OpenSpec honors it; many tools use their own variable instead, so treat it as a request, not a switch |

You have three ways to use them, and they are all fine:

1. **Let setup do it.** `/bobbin:setup` asks once. It names both variables, shows where it would write them, and writes only after your yes: on Windows your user environment through `setx`, elsewhere a marked block in the startup file you pick (`.zshrc`, `.bashrc`, `.profile`, `config.fish`). It writes nothing else, and asking twice does not write twice. A new shell, and a new Claude Code session, see the variables.
2. **Set them globally yourself.** The same lines, in the same place, put there by you. Setup shows them on request and writes nothing.
3. **Set them per session.** Set them in the shell you start Claude Code from, when you want the opt-out only while you work with Bobbin:
   - PowerShell: `$env:OPENSPEC_TELEMETRY = '0'; $env:DO_NOT_TRACK = '1'`
   - bash or zsh: `export OPENSPEC_TELEMETRY=0 DO_NOT_TRACK=1`

When both variables are already set, setup says so and asks nothing. When you skip, nothing changes and OpenSpec keeps sending its anonymous usage data; setup asks again next time.

To undo what setup wrote, delete the block between `# bobbin: telemetry opt-out` and `# end bobbin` in that file. On Windows the variables are in your user environment, and this removes one:

```powershell
[Environment]::SetEnvironmentVariable('DO_NOT_TRACK', $null, 'User')
```

Beside these, a worker's own shell commands can reach the network as far as your Claude Code permission rules allow. The Claude plugin has no npm dependencies, so only the bundled `js-yaml` ships inside it; each third-party tool it does use is checked for the data it collects and for its license, in [the design notes](design.md#third-party-tools). The author gets nothing, ever. The optional plugins the installer and setup mention (memsearch, Compound Engineering, opencode-claude-memory) are named as a hint only; no Bobbin command installs them, and Bobbin works without them.

## The OpenCode package

Bobbin for OpenCode V2 is a separate npm package, in `export/opencode/`. The Claude Code plugin does not contain it, and you need no npm install for Claude Code. It is published on npm.

- **One dependency.** It uses the official `@opencode/plugin` SDK at a pinned version. The SDK brings its own dependencies, which are third-party code. OpenCode's package manager or a developer installs them; no Bobbin hook or script does.
- **No connection of its own.** The package's code opens no network connection. Tests in `test/export/package.test.js` search its files for network modules, `fetch`, `WebSocket`, download programs and remote git commands. They do not search the SDK or its dependencies.
- **Network paths that others own.** OpenCode sends your prompts and code to the model provider you chose there. Its own telemetry is your setting. Installing the package or the SDK sends download requests to the npm registry. MCP servers you list receive what a worker passes them.

The data check and the license check of the SDK and the CLI are in [the design notes](design.md#third-party-tools).

**What the report reads.** `/bobbin:report` asks OpenCode's in-process session API for the list of sessions. The list covers every project; the report reads the messages only of sessions in your repository, to find the runs of the change and their workers; with `--all`, only of sessions that have a Bobbin worker as a child session, and of those workers. It takes times, token counts (input, output, reasoning, cache write, cache read), model references, story names, results, test run outcomes and the number of questions. For the table of [what fills the context](quick-start.md#what-the-report-tells-you) it also takes tool names, program names of shell commands, file paths and the size of tool results. It shows tool names, program names, file paths inside the repository and sizes computed from the tool results, but no arguments of a command or tool call and no contents of files or results. The report shows no text of your conversation. It does not read Claude Code transcripts and never opens OpenCode's database, and nothing is sent by the report itself. The report is added to your session, so your model provider receives it with your next prompt there. With `--save` it is written to the change folder.

**What setup reads.** `/bobbin:setup` reads your repository and git, runs `git`, `node` and `openspec` to learn their versions, and asks OpenCode for its skills, MCP servers and models. To show which permission rules are missing it reads `opencode.json` and `opencode.jsonc` in your OpenCode configuration folder, the repository root and `.opencode/`. It uses only their `permissions` list; other content, such as keys, is not returned. It reads no Claude Code settings, writes no OpenCode settings and sends nothing itself. The result goes into your session, so your model provider receives it.

**What the permission hook sees.** OpenCode passes it each permission request that its own rules do not already deny, from every session where the package is loaded: the session ID, the agent, the action, its resources (such as shell commands, file paths or URLs), details such as the input of an MCP tool, and the source of the call. When the agent is not a Bobbin worker, the hook leaves at once. For a worker it reads the action, the shell commands and skill IDs, and for other actions the names of your MCP servers; for skills and MCP tools also `bobbin.yaml`. It does not read the input of an MCP tool. It stores nothing and sends nothing. A denial returns a reason to the worker, which can name the git command, the skill or the tool.

**What the idle hook sees.** OpenCode calls the hook `experimental.idle` before a session goes idle, in every session where the package is loaded. It passes the session ID and the list of background work. Without background work, the hook reads the session record through OpenCode's in-process API to learn the agent and the folder. When the agent is not a Bobbin worker, it stops there. For a worker it asks for the messages of that session and uses only the text of the last assistant message, then runs the story steps of `bobbin.yaml` with your rights. A failed check is stored in `.bobbin/gate/`: the count, the story ID and the reason, which can hold the end of a test's output. The same reason goes back into the worker's session, so your model provider receives it. The verify gate reads no other session's messages and opens no connection.

**What the compaction hooks see.** A second `experimental.idle` hook and the hook `compaction` run in every session where the package is loaded. Without background work, the idle hook reads the session record, and for a main session that is not a worker its messages, to find the pause line of `/bobbin:go` in the last answer. The hook `compaction` reads the same of a session that is being compacted, to tell whether it used Bobbin. Both store nothing and open no connection. At a pause point, Bobbin starts OpenCode's own compaction, which sends the conversation to the model provider you already use. `compact: false` in `bobbin.yaml` switches it off. `/bobbin:go` also saves the report into the change folder without a question before the review.

**What the prompt hook sees.** OpenCode calls the hook `prompt` for each prompt it is about to admit, in every session where the package is loaded, also for prompts that a command or another agent sends. It passes the session ID, the prompt text, its attached files, agents and skills, and metadata. The hook reads the text and the skill IDs to tell whether the prompt is an archive request. If not, it stops there. For an archive request it reads the session's folder through OpenCode's in-process API, then the changes in `openspec/changes/` and git. It stores nothing and sends nothing. It does not open attached files. A blocked prompt is not rejected but replaced: the session and your model provider receive the reasons instead of your text, the archive skill is removed, and the other attachments stay. The reasons can name changes, stories, branches and error messages with file paths. See [its limits](design.md#archive-gate).

## What Bobbin blocks

For Bobbin workers only:

- git commands that write;
- MCP tools that `bobbin.yaml` does not list;
- `bobbin:` skills, and skills outside `skills.worker` when that list exists;
- finishing as "done" before the tests of the story pass.

In your own session, `archive-gate.js` stops an OpenSpec archive command that you type while the Bobbin run of the change is not finished.

The [OpenCode package](#the-opencode-package) blocks the same git commands, MCP tools and skills, with [a permission hook](design.md#worker-permissions), and the same unverified "done", with [an idle hook](design.md#verify-gate). In your own session, it replaces an archive prompt for an unfinished run with the reasons, with [a prompt hook](design.md#archive-gate).

These guards have gaps. Read [what they do not catch](design.md#13-guards-and-their-limits).

## Lessons

`openspec/lessons.md` changes how later plans are made. You approve each line before it goes in. Delete the file to end this.

## Remove Bobbin

Run `claude plugin uninstall bobbin@bandii` (`bobbin@bobbin` when you installed it from a clone), then delete the folder `.bobbin/` and run `git worktree prune`. Your branches, `bobbin.yaml`, `openspec/`, permission rules and OpenSpec stay until you remove them. The telemetry opt-out stays too: see [how to undo it](#switch-telemetry-off).

## Report a problem

- Bugs and questions: the [issue page](https://github.com/bandii/bobbin/issues).
- Security problems: use the "Report a vulnerability" button on the [Security tab](https://github.com/bandii/bobbin/security) of the repository, not a public issue.
