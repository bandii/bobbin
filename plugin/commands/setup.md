---
description: Prepare this repository for Bobbin (checks, OpenSpec, bobbin.yaml, permissions)
---

Run this command from the repository root. It checks the machine and the repository, fixes what the human agrees to, and ends with a summary. All checks come from one script, `scripts/setup.js`. It prints one JSON line. Do not run any other check yourself; the one exception is `openspec version` in step 2 of section 2.

## 1. Check

Collect the distinct `<server>` parts of the `mcp__<server>__<tool>` tools in this session (for example `mcp__playwright__browser_click` gives `playwright`). Join them with commas. Use an empty value when the session has no such tool. Then run:

`node "${CLAUDE_PLUGIN_ROOT}/scripts/setup.js" check --servers <list>`

Pass only names made of letters, digits, `_` and `-`. When the script prints `ok: false`, show its `error` and stop.

The result has `machine`, `machineReady`, `openspec`, `storyRule`, `lessonsRule`, `bobbinDir`, `config`, `permissions` and `mcp`.

When the check cannot start because `node` is not found, or its `error` says that `git` is not found, name the program and its download page, and stop: Git from https://git-scm.com/downloads, Node.js from https://nodejs.org/en/download. Read the minimum Node.js version from `tested-versions.json` in the plugin folder (`${CLAUDE_PLUGIN_ROOT}/tested-versions.json`).

Setup never uses `sudo` and never tries a second install method. A failed install needs a decision from the human.

When the item `git` or `node` of `machine` is `missing` or `too-old`, show each item that is not `ready` with its `fix` (a plain string: a download page or a command) and stop. Setup installs neither Git nor Node.js. A `missing` `openspec` or `openspec-skills` does not stop here: go on to section 2.

## 2. OpenSpec

Work through these in order. Each `fix` is a command. Show it before you ask.

1. `openspec` in state `missing`: show its `fix` (`npm install -g @fission-ai/openspec@<tested version>`), ask with `AskUserQuestion`, run it, and run `check` again. On a decline or an error, stop.
2. `openspec` in state `other-version`: show the found and the expected version and the `fix`. Then run `openspec version`. When its output contains `standalone`, the installed CLI is an older standalone one. Also show `openspec install <tested version>`, which updates it in its place and which the user runs: setup does not run `openspec install`. Warn that the npm command of the `fix` adds a second copy, and that the order of `PATH` decides which one runs. On any other output, or an error, add nothing. Then ask: "Install the tested version", "Continue" or "Stop". `newer`: show both versions and the command, and ask: "Continue" or "Stop".
3. `openspec.initialized` is false, or `openspec.skills` is false: show the command of the `fix` of the item `openspec-skills`, `openspec init --tools claude --scope global --no-animation --no-copilot-cloud`, and ask once. Use this one command in every case: no `openspec/` folder, no skills, or neither. The skills go on the machine only, never into the repository. Skills that the repository already holds count as installed, so setup does not run the command for them. When the repository has its own skills but no `openspec/` folder, say before the question that the command removes those skills from the repository. On yes, run `git status --porcelain` before and after the command, and list the new files. Run `check` again. On a decline or an error, stop.

After the command installed skills, say to start a new Claude Code session when `/openspec-propose` is not available yet.

## 3. Story rule

When `storyRule.present` is false, show `storyRule.snippet` and ask before you change `openspec/config.yaml`. On yes, add it with the Edit tool as a text edit. Never load and dump the YAML, so comments stay. Three cases:

- no `rules:` key: append `rules:`, `  tasks:` and the snippet at the end of the file;
- `rules:` without `tasks:`: add `  tasks:` and the snippet as the last entry under `rules:`;
- `rules.tasks` exists: add the snippet items at the end of that list.

Then run `check` again and confirm `storyRule.present`. On a decline, say that `/bobbin:run` offers the story format per change.

When `lessonsRule.present` is false, show `lessonsRule.snippet`, ask, and add it the same way, with the same three text-edit cases, after the story rule entries (at the end of the `rules.tasks` list). Then run `check` again and confirm `lessonsRule.present`. On a decline, say that OpenSpec's skills will not read the memo `openspec/lessons.md`, while the planning step still does.

## 4. Bobbin folder

When `bobbinDir.gitignore` is false, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/setup.js" prepare`. It writes only `.bobbin/.gitignore`. Report `ignored`.

## 5. bobbin.yaml

- Missing, or present and valid: call the skill `bobbin:bobbin-scan` with the `Skill` tool. Say in the arguments that setup started it, so it skips its own MCP hint. When the file is up to date, the skill stops.
- Present and valid with `config.warnings` (for example `unowned-file`): show each warning. Say that stories cannot change unowned files, and that adding them to a component's `paths` lets stories change them.
- Present and invalid (`config.ok` is false): show `config.errors`. Do not overwrite the file.

## 6. Permissions and MCP

Run `check --servers <list>` again. Show the rules of `permissions`, which are present and which are missing. Say the missing ones go in `.claude/settings.json` or in the user's own settings. Show them as text; do not write them.

When `bobbin.yaml` has `notes`, tell the human to add a `Skill(<name>)` rule for each skill that the `notes` name (overall, role and component notes). Without the rule, Claude Code may deny the call. Setup does not find these names itself, because notes are free text.

Show the MCP warnings: `mcp.missing` (servers in `bobbin.yaml` that this session lacks), and `mcp.unlisted` as a hint (servers the session has that `bobbin.yaml` does not name). When `mcp.none` is true, say the session has no MCP server. Say that an editor's own MCP server (JetBrains, VS Code and others) gives workers editing and refactoring tools, and that the user enables it in the editor and adds it with `claude mcp add`, using the command the editor shows.

For `mcp.unlisted`, tell the user to add the servers workers should use to the `mcp` list of `bobbin.yaml`, and show the entry, for example `mcp: [context7, jetbrains]`. An entry is a plain string: a server name, or `server/tool` for one tool, such as `github/get_file_contents`. Setup does not guess which server is an IDE server and changes no file for it.

## 7. Telemetry

When `telemetry.ready` is true, say in one line that the opt-out is already set in the environment, and go on.

When it is false, offer it once. Show the variables of `telemetry.vars` with their `why`, and say what each does: `OPENSPEC_TELEMETRY=0` stops OpenSpec from sending anonymous usage data, and `DO_NOT_TRACK=1` asks any other command line tool that honors the convention to collect nothing. Say that Bobbin itself sends nothing either way.

When `telemetry.set` holds a value for one variable, say which one the human already chose, and that only the other one is offered. `telemetry.missing` names what is left.

Then show the places in `telemetry.targets` and ask with `AskUserQuestion`. Offer, in this order:

1. one option per target with `offer` true (on Windows there is one target, `setx`), with `label` as the option and the `lines` as the description. Put the target with `isLoginShell` first, and say when its file does not exist yet (`exists` false), because the script creates it;
2. "Show me the lines, I add them myself";
3. "Skip".

On a target, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/setup.js" telemetry --target <id>` with the `id` of that target. The ids are short names (`zshrc`, `bashrc`, `bash_profile`, `profile`, `fish`, `windows-user-env`), never paths. The script writes a marked block (`# bobbin: telemetry opt-out` ... `# end bobbin`) or, on Windows, runs `setx`. Report `written`: when it is false the block was already there. Say that a new shell, and a new Claude Code session, see the variables.

On "Show me the lines", print the `lines` of the target with `isLoginShell` and its `file`. Also show the per-session form for the human's shell: PowerShell `$env:OPENSPEC_TELEMETRY = '0'`, bash `export OPENSPEC_TELEMETRY=0`. Write nothing.

On "Skip", say that OpenSpec keeps sending anonymous usage data, and that `/bobbin:setup` asks again.

Never write a startup file in any other way: only this script writes it, and only for a target the human picked.

## 8. Summary

Write the actions taken and what is left. Then the next steps: `/bobbin:go <description or file>`, or `/openspec-propose`, then `/bobbin:run <change>` and `/bobbin:report <change>`. End with one update line: turn on auto-update in `/plugin` for the marketplace you installed Bobbin from, or run `claude plugin update bobbin@<marketplace>`.

## Rules

- Never write Claude Code settings (`.claude/settings.json` and the like) or `.gitignore`. Show rules; the human adds them.
- The one thing setup may write outside the repository is the telemetry opt-out, through `setup.js telemetry`, and only for the place the human picked in step 7. Never edit a startup file with a file tool.
- Never write to git: no `commit`, `merge`, `push` or `worktree`. The human commits.
- Ask before each step that changes the repository.
- Headless: when `AskUserQuestion` is not available or returns no answer, install nothing and change nothing that needs a yes, report the commands, write a summary of the state and the next step, and end.
