# Proposal

## Why

`/bobbin:setup` is still a placeholder. It only tells the user to run the installer. A new user has no way to prepare a repository for Bobbin from inside Claude Code: OpenSpec init, the story rule, `bobbin.yaml`, the `.bobbin/` ignore and the permission rules are all manual. The `project-setup` spec already defines the behavior, so this change builds it.

## What Changes

- Add a setup script (`plugin/scripts/setup.js`) that checks the repository and the machine and prints one JSON result. It reads only, except one subcommand that creates `.bobbin/.gitignore`.
- Replace the placeholder `plugin/commands/setup.md` with the real setup flow. The command uses the script, asks before each change, runs `openspec init` when needed, adds the story rule to `openspec/config.yaml` as a text edit, runs `bobbin-scan`, shows the permission rules and ends with a summary.
- Add the unlisted MCP servers hint to the `bobbin-scan` skill for a scan that runs on its own. The `project-scan` spec already requires it.
- Name the permission rules that setup shows: `Bash(git:*)` replaces "read-only git commands", because the worker guard already limits workers to read-only git. Add `Bash(cd:*)` and `Bash(node:*)`.
- Update `docs/design.md` §4 and §7 to match.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `project-setup`: the permission rules requirement names the exact rules, including `Bash(git:*)`, `Bash(cd:*)` and `Bash(node:*)`. The MCP requirements say that the available servers are the servers of the current session.
- `plugin-packaging`: add a "Setup script" requirement, like the "Go script" and "Scan script" requirements.

## Impact

- New: `plugin/lib/setup.js`, `plugin/scripts/setup.js` and their tests.
- Changed: `plugin/commands/setup.md`, `plugin/skills/bobbin-scan/SKILL.md`, `test/packaging/inventory.test.js`, `docs/design.md`.
- No new dependencies. No change to Claude Code settings, the user's `.gitignore` or the installer.
