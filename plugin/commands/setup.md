---
description: Prepare this repository for Bobbin (checks, OpenSpec, bobbin.yaml, permissions)
---

Run this command from the repository root. It checks the machine and the repository, fixes what the human agrees to, and ends with a summary. All checks come from one script, `scripts/setup.js`. It prints one JSON line. Do not run any other check yourself.

## 1. Check

Collect the distinct `<server>` parts of the `mcp__<server>__<tool>` tools in this session (for example `mcp__playwright__browser_click` gives `playwright`). Join them with commas. Use an empty value when the session has no such tool. Then run:

`node "${CLAUDE_PLUGIN_ROOT}/scripts/setup.js" check --servers <list>`

Pass only names made of letters, digits, `_` and `-`. When the script prints `ok: false`, show its `error` and stop.

The result has `machine`, `machineReady`, `openspec`, `storyRule`, `lessonsRule`, `bobbinDir`, `config`, `permissions` and `mcp`.

When `machineReady` is false, show each item that is not `ready` with its `fix` (a plain string: the installer command `install/install.ps1` on Windows or `install/install.sh` elsewhere) and stop. For `other-version` and `newer`, show the found and the expected version and the install command, and ask with `AskUserQuestion` whether to continue.

## 2. OpenSpec

- `openspec.initialized` is false: ask, then run `openspec init --tools claude --no-animation --no-copilot-cloud`. List the new files from `git status --porcelain` before and after. Run `check` again.
- `initialized` is true and `skills` is false: say the OpenSpec skills are missing, point to `install/install.ps1` or `install/install.sh`, and stop.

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
- Present and invalid (`config.ok` is false): show `config.errors`. Do not overwrite the file.

## 6. Permissions and MCP

Run `check --servers <list>` again. Show the rules of `permissions`, which are present and which are missing. Say the missing ones go in `.claude/settings.json` or in the user's own settings. Show them as text; do not write them.

When `bobbin.yaml` has `notes`, tell the human to add a `Skill(<name>)` rule for each skill that the `notes` name (overall, role and component notes). Without the rule, Claude Code may deny the call. Setup does not find these names itself, because notes are free text.

Show the MCP warnings: `mcp.missing` (servers in `bobbin.yaml` that this session lacks), and `mcp.unlisted` as a hint (servers the session has that `bobbin.yaml` does not name). When `mcp.none` is true, say the session has no MCP server. Say that an editor's own MCP server (JetBrains, VS Code and others) gives workers editing and refactoring tools, and that the user enables it in the editor and adds it with `claude mcp add`, using the command the editor shows.

For `mcp.unlisted`, tell the user to add the servers workers should use to the `mcp` list of `bobbin.yaml`, and show the entry, for example `mcp: [context7, jetbrains]`. An entry is a plain string: a server name, or `server/tool` for one tool, such as `github/get_file_contents`. Setup does not guess which server is an IDE server and changes no file for it.

## 7. Summary

Write the actions taken and what is left. Then the next steps: `/bobbin:go <description or file>`, or `/openspec-propose`, then `/bobbin:run <change>` and `/bobbin:report <change>`. End with one update line: turn on auto-update for the `bobbin` marketplace in `/plugin`, or run `claude plugin update bobbin`.

## Rules

- Never write Claude Code settings (`.claude/settings.json` and the like) or `.gitignore`. Show rules; the human adds them.
- Never write to git: no `commit`, `merge`, `push` or `worktree`. The human commits.
- Ask before each step that changes the repository.
- Headless: when `AskUserQuestion` is not available or returns no answer, change nothing that needs a yes, write a summary of the state and the next step, and end.
