---
description: Prepare this repository for Bobbin (checks, OpenSpec, bobbin.yaml, permissions)
---

Run this command from the repository root. It checks the machine and the repository, fixes what the human agrees to, and ends with a summary. All checks come from the tool `bobbin_host_setup`. It changes nothing. Do not run any other check yourself; the one exception is `openspec version` in step 2 of section 2.

Ask every question with the `question` tool. Run every command with the `shell` tool.

## 1. Check

Call the tool `bobbin_host_setup`. "Check again" below means: call it again. When it answers `ok: false`, show its `error` and stop. When the `error` says that `git` is not found, name Git and its download page, https://git-scm.com/downloads.

The result has `host`, `machine`, `machineReady`, `openspec`, `storyRule`, `lessonsRule`, `bobbinDir`, `config`, `models`, `permissions`, `mcp`, `telemetry`, `errors` and `warnings`.

When `host.ok` is false, show `host.errors` and `host.tested`, say that the host is unsupported and that `/bobbin:run` refuses to start on it, and stop: install and change nothing. Show `warnings`. The other `errors` can wait: section 5 checks `bobbin.yaml` and the models.

Setup never uses `sudo` and never tries a second install method. A failed install needs a decision from the human.

When the item `git` or `node` of `machine` is `missing` or `too-old`, show each item that is not `ready` with its `fix` (a plain string: a download page or a command) and stop. Setup installs neither Git nor Node.js. A `missing` `openspec` or `openspec-skills` does not stop here: go on to section 2.

## 2. OpenSpec

Work through these in order. Each `fix` is a command. Show it before you ask.

1. `openspec` in state `missing`: show its `fix` (`npm install -g @fission-ai/openspec@<tested version>`), ask, run it, and check again. On a decline or an error, stop.
2. `openspec` in state `other-version`: show the found and the expected version and the `fix`. Then run `openspec version`. When its output contains `standalone`, the installed CLI is an older standalone one. Also show `openspec install <tested version>`, which updates it in its place and which the user runs: setup does not run `openspec install`. Warn that the npm command of the `fix` adds a second copy, and that the order of `PATH` decides which one runs. On any other output, or an error, add nothing. Then ask: "Install the tested version", "Continue" or "Stop". `newer`: show both versions and the command, and ask: "Continue" or "Stop".
3. `openspec.initialized` or `openspec.skills` is false (`openspec.skills` says whether OpenCode offers both `openspec-propose` and `openspec-archive-change`): show the command `openspec init --tools opencode --scope global --no-animation --no-copilot-cloud`, and ask once. Use this one command in every case: no `openspec/` folder, no skills, or neither. The skills go on the machine only, never into the repository. Skills that the repository already holds count as installed, so setup does not run the command for them. When the repository has its own skills but no `openspec/` folder, say before the question that the command removes those skills from the repository. On yes, run `git status --porcelain` before and after the command, and list the new files. Check again. On a decline or an error, stop.

When the command succeeded and `openspec.skills` is still false, say to start a new OpenCode session and to run `/bobbin:setup` again there. Do not run the command a second time; go on.

## 3. Story rule

When `storyRule.present` is false, show `storyRule.snippet` and ask before you change `openspec/config.yaml`. On yes, add it with the `edit` tool as a text edit. Never load and dump the YAML, so comments stay. Three cases:

- no `rules:` key: append `rules:`, `  tasks:` and the snippet at the end of the file;
- `rules:` without `tasks:`: add `  tasks:` and the snippet as the last entry under `rules:`;
- `rules.tasks` exists: add the snippet items at the end of that list.

Then check again and confirm `storyRule.present`. On a decline, say that `/bobbin:run` offers the story format per change.

When `lessonsRule.present` is false, show `lessonsRule.snippet`, ask, and add it the same way, with the same three text-edit cases, after the story rule entries (at the end of the `rules.tasks` list). Then check again and confirm `lessonsRule.present`. On a decline, say that OpenSpec's skills will not read the memo `openspec/lessons.md`, while the planning step still does.

## 4. Bobbin folder

When `bobbinDir.gitignore` is false, run `node "{{BOBBIN_ROOT}}/generated/scripts/setup.js" prepare`. It writes only `.bobbin/.gitignore`. Report `ignored`.

## 5. bobbin.yaml

- Missing, or present and valid: load the skill `bobbin:bobbin-scan` with the `skill` tool and follow it. Setup started it, so it skips its own MCP hint. When the file is up to date, the skill stops.
- Present and valid with `config.warnings` (for example `unowned-file`): show each warning. Say that stories cannot change unowned files, and that adding them to a component's `paths` lets stories change them.
- Present and invalid (`config.ok` is false): show `config.errors`. Do not overwrite the file.

Models: OpenCode takes its references from the `opencode.models` map of `bobbin.yaml`, as `provider/model` with an optional `#variant`. A role key (`worker`, `escalator`, `fixer`) is a direct reference and covers that role in every component. Only a role without one falls back to the mapping of its alias in `models` (for example `sonnet` or `opus`). After this step, check again. For each entry of `models` with `ok` false, show its `role` or `alias`, `ref` and `message`, and say that `/bobbin:run` stops before any branch until it is fixed. When an alias in use has no mapping, propose in chat a role reference for each role that uses it, first. Mention the alias mapping only as the fallback that older configurations use. Only the approved scan flow may add either one to `bobbin.yaml`. Never change the model of your own session.

## 6. Permissions and MCP

Check again. Each entry of `permissions` has a `rule`, an OpenCode V2 permission object, and `present`, which says whether the configuration files already allow it. Show which rules are present. Show the missing ones as one `permissions` list, in the order of the result, and say that they go at the end of the `permissions` list in the repository's `opencode.json` or `opencode.jsonc`, or in the user's own OpenCode configuration. The order matters: the last matching rule wins. Show them as text; do not write them. Say that the worker guard still denies git commands that write, also with the rule for `git *`.

When `bobbin.yaml` has `notes`, tell the human to add a `skill` allow object for each skill that the `notes` name (overall, role and component notes). Without the rule, OpenCode may deny the call. Setup does not find these names itself, because notes are free text.

When `mcp` is null, OpenCode could not list its MCP servers; `warnings` says why. Otherwise show `mcp.missing` (servers in `bobbin.yaml` that are not connected in OpenCode; say that workers cannot use them until then), and `mcp.unlisted` as a hint (connected servers that `bobbin.yaml` does not name). When `mcp.none` is true, say that OpenCode has no connected MCP server. Say that an editor's own MCP server (JetBrains, VS Code and others) gives workers editing and refactoring tools, and that the user enables it in the editor and adds it with `opencode mcp add`, using the command or address the editor shows.

For `mcp.unlisted`, tell the user to add the servers workers should use to the `mcp` list of `bobbin.yaml`, and show the entry, for example `mcp: [context7, jetbrains]`. An entry is a plain string: a server name, or `server/tool` for one tool, such as `github/get_file_contents`. Setup does not guess which server is an IDE server and changes no file for it.

## 7. Telemetry

`telemetry` is part of the result of the check.

When `telemetry.ready` is true, say in one line that the opt-out is already set in the environment, and go on.

When it is false, offer it once. Show the variables of `telemetry.vars` with their `why`, and say what each does: `OPENSPEC_TELEMETRY=0` stops OpenSpec from sending anonymous usage data, and `DO_NOT_TRACK=1` asks any other command line tool that honors the convention to collect nothing. Say that Bobbin itself sends nothing either way.

When `telemetry.set` holds a value for one variable, say which one the human already chose, and that only the other one is offered. `telemetry.missing` names what is left.

Then show the places in `telemetry.targets` and ask. Offer, in this order:

1. one option per target with `offer` true (on Windows there is one target, `setx`), with `label` as the option and the `lines` as the description. Put the target with `isLoginShell` first, and say when its file does not exist yet (`exists` false), because the script creates it;
2. "Show me the lines, I add them myself";
3. "Skip".

On a target, run `node "{{BOBBIN_ROOT}}/generated/scripts/setup.js" telemetry --target <id>` with the `id` of that target. The ids are short names (`zshrc`, `bashrc`, `bash_profile`, `profile`, `fish`, `windows-user-env`), never paths. The script writes a marked block (`# bobbin: telemetry opt-out` ... `# end bobbin`) or, on Windows, runs `setx`. Report `written`: when it is false the block was already there. Say that a new shell, and a new OpenCode session, see the variables.

On "Show me the lines", print the `lines` of the target with `isLoginShell` and its `file`. Also show the per-session form for the human's shell: PowerShell `$env:OPENSPEC_TELEMETRY = '0'`, bash `export OPENSPEC_TELEMETRY=0`. Write nothing.

On "Skip", say that OpenSpec keeps sending anonymous usage data, and that `/bobbin:setup` asks again.

Never write a startup file in any other way: only this script writes it, and only for a target the human picked.

## 8. Summary

Write the actions taken and what is left. Then the next steps: `/bobbin:go <description or file>`, or the skill `openspec-propose`, then `/bobbin:run <change>` and `/bobbin:report <change>`.

Before the update line, name the optional companion plugins. Say that Bobbin works without them and never installs them. Show the install commands as text:

- memory across sessions, in the format of Claude Code: `opencode plugin add opencode-claude-memory`;
- skills for debugging and review that `bobbin.yaml` can name: `opencode plugin add compound-engineering@git+https://github.com/EveryInc/compound-engineering-plugin.git`. How to bind them: https://github.com/bandii/bobbin/blob/master/docs/examples/compound-engineering.md.

Say that a `name@latest` install and a Git branch update themselves: OpenCode checks for a newer version on startup and every 24 hours.

End with one update line: run `opencode plugin check` and `opencode plugin update` for the installed Bobbin package.

## Rules

- Never write OpenCode settings (`opencode.json`, `opencode.jsonc` and the like), the settings of another host, or `.gitignore`. Show rules; the human adds them.
- The one thing setup may write outside the repository is the telemetry opt-out, through `setup.js telemetry`, and only for the place the human picked in step 7. Never edit a startup file with a file tool.
- Never write to git: no `commit`, `merge`, `push` or `worktree`. The human commits.
- Ask before each step that changes the repository.
- Headless (`opencode run`): when the `question` tool is not available, is rejected or returns no answer, install nothing and change nothing that needs a yes, report the commands, write a summary of the state and the next step, and end.
