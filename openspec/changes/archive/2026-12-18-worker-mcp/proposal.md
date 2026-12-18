# Proposal

## Why

Workers have a fixed tool list (`Read, Edit, Write, Glob, Grep, Bash`), so they cannot use any MCP server, not even read-only ones that help with the work, such as library docs or a browser for UI checks. Giving them every server would let a worker post to chat tools, move tickets or push through a GitHub server, outside what the conductor checks. The human should decide in `bobbin.yaml` which servers workers may use, and Bobbin should enforce it the same way it already guards git.

Setup was also specified to write permission rules into Claude Code's settings. Claude Code settings belong to the user: Bobbin should show what is needed and let the user add it.

## What Changes

- **A top-level `mcp` list in `bobbin.yaml`.** Each entry is a server name (`context7`) or one tool of a server (`github/get_file_contents`), written as the server appears in Claude Code's tool names `mcp__<server>__<tool>`. The list applies to every worker. Without it, workers get no MCP tools, as today. There are no per-component lists: the guard cannot reliably tell which story a worker is on, so it could not enforce them.
- **worker-guard also guards MCP calls.** The hook is registered for `Bash` and for `mcp__*` tools. For a worker, an MCP call is allowed only when it matches the list; every other MCP call is blocked with a message naming the allowed entries. Unlike the git check, the MCP check blocks when it cannot decide (for example, `bobbin.yaml` is invalid), because an MCP call can reach outside the repository.
- **The worker inherits MCP tools.** `bobbin-worker` drops its fixed `tools` list, so it receives the session's MCP servers (user, project and plugin servers), and lists the built-in tools it must not have in `disallowedTools`. Plugin subagents cannot bring their own servers, so only servers already configured for the session can be used.
- **The conductor tells workers the list**, so they do not try tools the guard will block.
- **Setup and the installer do not edit Claude Code settings.**
  - **BREAKING** for the setup spec: setup no longer writes permission rules to `.claude/settings.json`. It prints the rules workers need (including `mcp__<server>` rules), says where to add them, and reports which are present.
  - Setup also warns about `mcp` entries naming a server that is not configured.
  - The installer spec states that it only uses `claude plugin` commands.
- **Docs:** `docs/design.md`, `docs/quick-start.md` and the README show the `mcp` setting, the guard limit, and that permission rules are the user's to add.

**Out of scope.** Per-component MCP lists. Web tools (`WebFetch`, `WebSearch`) for workers. Worker-only servers, which plugin agents cannot have.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `project-config`: the optional top-level `mcp` list, its entry format and validation.
- `worker-guard`: the guard also covers `mcp__*` tool calls from workers, allows only the listed entries, and fails closed for MCP.
- `epic-execution`: worker instructions list the `mcp` entries.
- `project-setup`: setup shows permission rules instead of writing them, and warns about `mcp` entries for servers that are not configured.
- `installer`: no edits to Claude Code settings files.

## Impact

- Code: `plugin/lib/validate-config.js` (the `mcp` key), new `plugin/lib/mcp.js` (entry matching), `plugin/hooks/worker-guard.js`, `plugin/hooks/hooks.json` (matcher `Bash|mcp__.*`), `plugin/agents/bobbin-worker.md`.
- The conductor and setup are still placeholders; their parts of this change are recorded in their specs and built with them. The installer already writes no settings files; this change only records the rule.
- Tests: `test/lib/validate-config.test.js`, new `test/lib/mcp.test.js`, `test/packaging/worker-guard.test.js`, `test/packaging/worker.test.js`.
- Docs: `docs/design.md` §4, §5 and §7, `docs/quick-start.md`, `README.md`.
- No new dependencies.
