# Design

## Context

`plugin/commands/setup.md` is a placeholder. The `project-setup` spec defines the behavior. The installer (`install/install.js`) has the machine checks, but it is not part of the installed plugin, so the plugin cannot call it. `plugin/lib/go.js` already finds the OpenSpec skills (`skillsInstalled`, a private helper that this change moves to `plugin/lib/skills.js` so setup can share it), `plugin/lib/bobbin-dir.js` already writes `.bobbin/.gitignore`, `plugin/lib/validate-config.js` checks `bobbin.yaml`, and `plugin/lib/mcp.js` builds MCP permission rules.

## Goals / Non-Goals

Goals:
- A real `/bobbin:setup` that follows every requirement of `project-setup`.
- One script for all checks, so the command stays a short dialogue.

Non-goals:
- No change to the installer or to Claude Code settings.
- No new skill. The command body holds the dialogue, like `/bobbin:go`.

## Decisions

### 1. Command only, no setup skill

`/bobbin:setup` is a command file with the full procedure, like `go.md`. A separate skill adds a second file with no new behavior. Section 7 of `docs/design.md` changes from "Command + skill" to "Command; script `plugin/scripts/setup.js`".

### 2. Setup script

`plugin/scripts/setup.js` is a thin entry point. The logic is in `plugin/lib/setup.js`. It prints one JSON line, like `go.js`.

| Call | Writes | Result |
|---|---|---|
| `node setup.js check [--servers <a,b>]` | nothing | the full state, see decision 3 |
| `node setup.js prepare` | `.bobbin/.gitignore` only, through `ensureBobbinDir` | `{ ok, created, ignored }` |

Exit 0 for a result, 2 for bad arguments or no git repository (`{ ok: false, error }`). `--servers` takes a comma list of server names. Each name must match `^[A-Za-z0-9_-]+$`. An empty value (`--servers ""` or `--servers=`) means "the session has no MCP server". Without `--servers`, the result has `mcp: null`.

The lib takes `{ home, run, platform, nodeVersion }` as options, so tests use a temp home folder and a fake `run` for version commands.

### 3. Check result

```json
{
  "ok": true,
  "machine": [{ "id": "git", "state": "ready", "found": "2.47.0" }, ...],
  "machineReady": true,
  "openspec": { "initialized": true, "skills": true },
  "storyRule": { "present": false, "snippet": "<YAML text>" },
  "bobbinDir": { "gitignore": false, "ignored": false },
  "config": { "exists": true, "ok": true, "errors": [], "warnings": [] },
  "permissions": [{ "rule": "Bash(git:*)", "present": true }, ...],
  "mcp": { "missing": ["playwright"], "unlisted": ["jetbrains"], "none": false }
}
```

- **machine.** Items `git`, `node`, `openspec` and `openspec-skills`, with the states of the installer: `ready`, `missing`, `too-old` (Node.js below `tested-versions.json`), `other-version` (`openspec` older than tested) and `newer` (`openspec` newer than tested). Every non-ready item has `fix`: the installer command for the platform (`install/install.ps1` on Windows, `install/install.sh` elsewhere), and for `openspec` also `npm install -g @fission-ai/openspec@<tested>`. No network lookup. `machineReady` is false when an item is `missing` or `too-old`.
- **openspec.** `initialized` is true when `openspec/config.yaml` or `openspec/config.yml` exists. `skills` reuses `skillsInstalled` from `plugin/lib/skills.js`: `openspec-propose` must exist.
- **storyRule.** The rule text is a constant in `plugin/lib/setup.js`: the first three `tasks` rules of this repository's `openspec/config.yaml` (not the "Bobbin only" fourth rule). `present` is true when `openspec/config.yaml` contains the first line of the first rule. `snippet` is the YAML list items to insert under `rules.tasks`.
- **bobbinDir.** `gitignore` is true when `.bobbin/.gitignore` exists. `ignored` is the result of `git check-ignore -q .bobbin/worktrees`. A user rule that already ignores `.bobbin/` also counts.
- **config.** From `checkConfig(repoRoot)`. `exists` is false when the file is missing.
- **permissions.** See decision 5. Empty when `bobbin.yaml` is missing or invalid, except the fixed rules.
- **mcp.** See decision 6.

### 4. OpenSpec init and the story rule

- Init command: `openspec init --tools claude --no-animation --no-copilot-cloud`. Checked on 2026-12-21 with OpenSpec 2.4.1 in a scratch repo: the default scope is global (skills in `~/.agents/skills/`), and the command asks nothing. The command lists the new files from `git status --porcelain` before and after.
- When `initialized` is true and `skills` is false, setup stops and points to the installer.
- The story rule is added with the Edit tool as a text edit, never by loading and dumping YAML, so comments survive:
  - no `rules:` key: append `rules:`, `  tasks:` and the snippet at the end of the file;
  - `rules:` without `tasks:`: add `  tasks:` and the snippet as the last entry under `rules:`;
  - `rules.tasks` exists: add the snippet items at the end of that list.
- After the edit, setup runs `check` again and confirms `storyRule.present`.

### 5. Permission rules

The shown rules, in this order:

1. `Edit(/.bobbin/worktrees/**)`. A leading `/` is relative to the project root in Claude Code's path rules. Edit rules also cover Write.
2. `Bash(cd:*)`, `Bash(node:*)` and `Bash(git:*)`.
3. `Bash(<program>:*)` for each distinct first item (`cmd[0]`, plus `windows[0]` and `macos[0]` when present) of every `story`, `component` and `full` step, without the ones above.
4. `permissionRules` from `plugin/lib/mcp.js` for the `mcp` list.

`Bash(git:*)` and not a list of read-only git commands: the epic test runs (`docs/design.md`, field notes) showed workers stop on compound and unusual git commands. The `worker-guard` hook already blocks every git write for workers, so the broad rule gives no new write access. This choice changes the `project-setup` requirement, see the delta spec.

`present` is true when the exact rule text is in `permissions.allow` of `.claude/settings.json`, `.claude/settings.local.json` or `<home>/.claude/settings.json`. Setup reads these files and never writes them. A broader rule (such as `Bash(*)`) does not count; the user can ignore the line.

### 6. MCP servers come from the session

Three sources were possible: the config files (`.mcp.json`, `~/.claude.json`), `claude mcp list`, or the session's own tool names. `claude mcp list` health-checks every server, so it can be slow and use the network. The config files miss plugin servers and claude.ai connectors. The session's tool names are exactly what a worker inherits, and they use the same names as `worker-guard` (`mcp__<server>__<tool>`).

So the command collects the distinct `<server>` parts of its own `mcp__<server>__<tool>` tools and passes them with `--servers`. The script compares:

- `missing`: servers in the `mcp` list that are not in `--servers`;
- `unlisted`: servers in `--servers` that the `mcp` list does not name;
- `none`: true when `--servers` is empty.

### 7. Scan hint

`bobbin-scan` gets a closing step: when it runs on its own, it runs `setup.js check --servers <list>` and shows `mcp.unlisted` as the hint. When `/bobbin:setup` starts the scan, the command says so in the skill arguments and the skill skips the hint.

### 8. Command procedure

1. Run `check` with `--servers`. When `machineReady` is false, show each item with its `fix` and stop. For `other-version` and `newer`, show both versions and the install command, and ask whether to continue.
2. OpenSpec: init after asking, or stop when the skills are missing.
3. Story rule: when missing, show the snippet and ask. On a decline, say that `/bobbin:run` offers the story format per change.
4. Run `prepare` when `bobbinDir.gitignore` is false. Report `ignored`.
5. `bobbin.yaml`: when it is missing, call `bobbin:bobbin-scan`. When it exists, call the scan too; it stops when the file is up to date. When it exists and is invalid, show the errors and do not overwrite it.
6. Run `check` again. Show the permission rules (present and missing), where they go, and the MCP warnings and hint.
7. Summary: the actions taken, the next steps (`/bobbin:go <description or file>`, or `/openspec-propose`, `/bobbin:run <change>`, `/bobbin:report <change>`), and one update line: turn on auto-update for the `bobbin` marketplace in `/plugin`, or run `claude plugin update bobbin`.

Rules in the command: never write Claude Code settings or `.gitignore`; never write to git; headless rule as in `go.md`.

## Risks / Trade-offs

- The session's tool list can be long, and the model must read server names from it. Mitigation: the script validates each name, and a wrong list only changes a hint.
- An exact-text rule match misses broader rules. The user sees a "missing" line they can ignore.
- The story rule text is copied from this repository. When it changes here, the constant must change too. A test compares both.

## Manual checks

1. Scratch repo: `git init`, one `package.json` with `"test": "node --test"` and one test file, one commit. Copy `plugin/` from the merged epic to a folder outside the repository.
2. Run `claude --plugin-dir <copy>` in the scratch repo (interactive, because setup asks questions) and type `/bobbin:setup`.
3. Confirm: the machine check is ready; OpenSpec is initialized and the new files are listed; the story rule is in `openspec/config.yaml` with the rest of the file unchanged; `git check-ignore .bobbin/worktrees` succeeds and `.gitignore` is unchanged; `bobbin.yaml` passes validation; the rules are shown and no file in `.claude/` changed; the summary has the next steps and the update line.
4. Run `/bobbin:setup` again. Confirm it reports everything in place, asks nothing, and `git status` is the same.
5. Run `claude -p "/bobbin:setup" --plugin-dir <copy>` in the same repo. Confirm it ends with a summary and asks nothing.
