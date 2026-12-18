# Design

## Context

- `bobbin-worker` lists its tools (`Read, Edit, Write, Glob, Grep, Bash`), so it gets no MCP tools. A subagent without a `tools` line inherits every tool of the main session, MCP included. `disallowedTools` removes tools from that set.
- Plugin subagents ignore `mcpServers`, `hooks` and `permissionMode`, so the worker can only use servers already configured for the session (user, project `.mcp.json`, plugins), and its limits must come from a hook.
- `worker-guard` is registered for `Bash` only. It identifies a worker by `agent_type: bobbin:bobbin-worker` and fails open.
- A `PreToolUse` hook does not know which story a worker is on. Only the worker's final message carries `STORY:`, and nothing guarantees an earlier marker. So the guard can enforce one list for all workers, not per-story lists.
- The conductor and setup are placeholders. Their parts of this change are specified here and built with them.

## Goals / Non-Goals

**Goals:**
- Workers can call the MCP tools that `bobbin.yaml` allows, and nothing else from MCP.
- The worker's built-in tools stay as they are today.
- No cost for the main session beyond a hook that exits at once.
- Bobbin never writes Claude Code settings.

**Non-Goals:**
- Limiting what an allowed MCP tool does (its arguments). An allowed server is trusted.
- Per-component lists, web tools for workers, and worker-only servers.

## Decisions

**One top-level list.** The guard only knows "this is a worker", so the list it enforces is global. Per-component lists were considered. They would need the story of each tool call, which the guard could only read from the worker's transcript, and only if a `STORY:` line is guaranteed to be there. Rejected as fragile. A component that sets `mcp` gets an "unknown key" style warning saying the setting is top-level, so the list is not silently ignored.

**Entry format: `server` or `server/tool`.** The server part is the one in Claude Code's tool names `mcp__<server>__<tool>`. For plugin servers that is the prefixed name, such as `plugin_playwright_playwright`. A server entry allows `mcp__<server>__*`; a tool entry allows exactly `mcp__<server>__<tool>`. Alternative: full tool names or wildcards. Rejected: `mcp__` prefixes are noise in a human-owned file, and wildcards add matching rules for little gain. Splitting a tool name: strip `mcp__`, then split at the first `__`.

**Worker frontmatter: no `tools`, with `disallowedTools`.** Dropping `tools` is the only way a plugin agent can receive servers it cannot name in advance. To keep the built-in set unchanged, the agent lists the built-ins it must not have in `disallowedTools`: `Agent`, `WebFetch`, `WebSearch`, `NotebookEdit`, `Skill`. A headless check (tasks) confirms which tools the worker really gets. Alternative: `tools: Read, ..., mcp__*`. Rejected: the docs show per-server wildcards only, and the server names are not known when the plugin is written.

**One hook, wider matcher.** `hooks.json` registers `worker-guard.js` for `Bash|mcp__.*`. The script runs the git check for `Bash` and the MCP check for `mcp__*`. Main-session calls exit at once in both cases, before any file is read. Alternative: a separate `mcp-guard` hook. Rejected: it would have the same worker test and the same input handling, so one script keeps the hook list short.

**Fail closed for MCP, open for git.** An unreadable or invalid `bobbin.yaml` in the main checkout blocks the MCP call with the error. The git check keeps failing open, as before. A bug there would block every worker command, while a blocked MCP call costs one tool call and the worker can finish with `RESULT: blocked`.

**Config validation.** `validate-config.js` accepts a top-level `mcp`, normalizes it to a list of `{ server, tool | null }`, and reports bad entries. The matching functions live in `plugin/lib/mcp.js`, shared by the guard and, later, the conductor and setup.

**Settings stay the user's.** Setup prints the allow rules as a JSON snippet with both possible locations, and checks the project and user settings files read-only to report what is already present. Without the rules, workers prompt for each call; setup says so. The installer already uses only `claude plugin` commands; the spec now states it.

## Risks / Trade-offs

- [One list for all workers is coarser than per component] → Tool entries keep the list narrow. Per-component lists can come back if the conductor ever gets a reliable way to label a worker's tool calls.
- [An allowed server has write tools (for example a GitHub server)] → Tool entries let the human allow only the read tools. The README says the guard limits which tools are called, not what they do.
- [Dropping `tools` gives the worker built-ins added in future Claude Code versions] → `disallowedTools` covers the known ones. The headless check lists what the worker has, and new risky built-ins are added there.
- [Users skip the permission rules and workers prompt a lot] → Setup prints the snippet every run until the rules are present, and the quick start shows it.
