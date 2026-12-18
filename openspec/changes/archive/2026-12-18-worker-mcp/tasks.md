# Tasks

## 1. The `mcp` setting
Story: config
Paths: plugin/lib/validate-config.js, plugin/lib/mcp.js, test/lib/validate-config.test.js, test/lib/mcp.test.js, docs/design.md, docs/quick-start.md
Acceptance: `mcp: [context7, github/get_file_contents]` validates; `mcp: playwright` and `mcp: [mcp__github__get_issue]` fail with the messages from the spec; a component-level `mcp` gives a warning

- [x] 1.1 In `plugin/lib/validate-config.js`, accept a top-level `mcp` (add it to `TOP_KEYS`):
  - normalize it to `[{ server, tool }]`, with `tool` set to `null` for a server entry;
  - report `bad-mcp` for a value that is not a list, an empty entry, more than one `/`, an empty part, or characters outside letters, digits, `-`, `_` and `.`;
  - make an entry starting with `mcp__` fail with a message suggesting the short form (`mcp__github__get_issue` → `github/get_issue`);
  - make `mcp` on a component a warning saying it is a top-level setting.

  Verify with `test/lib/validate-config.test.js` (`@worker-mcp.config ...`), covering the project-config delta scenarios "Full tool name", "Not a list" and "Per-component list", plus a valid server and tool entry, and a config with no `mcp` giving `mcp: []`.
- [x] 1.2 Add `plugin/lib/mcp.js` with:
  - `parseToolName(name)`: strip `mcp__` and split at the first `__`; `null` for a non-MCP name;
  - `isAllowed(entries, toolName)`;
  - `formatEntries(entries)`;
  - `permissionRules(entries)`: `mcp__<server>` or `mcp__<server>__<tool>`.

  Verify with `test/lib/mcp.test.js` (`@worker-mcp.config ...`), covering the delta scenarios "Server entry", "Tool entry" and "No mcp setting", plus server names containing `_` and `-` (`plugin_playwright_playwright`, `my-docs`).
- [x] 1.3 Document the setting:
  - in `docs/design.md` §5, the format example and one paragraph: entry forms, one list for all workers, no list means no MCP for workers;
  - in `docs/quick-start.md`'s `bobbin.yaml` section, a short "MCP for workers" paragraph with an example.

  Verify that both examples pass `validateConfig`, by pasting them into a test case in `test/lib/validate-config.test.js`.

## 2. Worker inherits MCP tools
Story: worker
Paths: plugin/agents/bobbin-worker.md, test/packaging/worker.test.js

- [x] 2.1 In `plugin/agents/bobbin-worker.md`:
  - remove the `tools` line;
  - add `disallowedTools: Agent, WebFetch, WebSearch, NotebookEdit, Skill`;
  - add a rule to the body: use only the MCP servers the conductor lists; any other MCP call is blocked; if the story needs one, finish with `RESULT: blocked` and name it.

  Verify with `test/packaging/worker.test.js` (`@worker-mcp.worker ...`):
  - there is no `tools` line, and `disallowedTools` lists the five tools;
  - the body mentions the MCP rule;
  - the existing result-block tests still pass;
  - `claude plugin validate plugin` reports no errors.

## 3. worker-guard checks MCP calls
Story: guard
Paths: plugin/hooks/worker-guard.js, plugin/hooks/hooks.json, test/packaging/worker-guard.test.js, test/packaging/hooks.test.js, README.md, docs/design.md
Depends: config
Acceptance: from a worker, `mcp__context7__query-docs` is allowed when `mcp` lists `context7`, `mcp__slack__send_message` is blocked with a reason listing `context7`, and the main session's MCP calls are never blocked

- [x] 3.1 In `plugin/hooks/worker-guard.js`, keep the `Bash` path as it is. For a worker calling an `mcp__*` tool:
  - load the main checkout's `bobbin.yaml` with `checkConfig`;
  - allow the call with `isAllowed`, or exit 2 with the reason from the spec;
  - on any error in this path, exit 2 with the error.

  Change the `PreToolUse` matcher in `hooks.json` to `Bash|mcp__.*`.

  Verify with `test/packaging/worker-guard.test.js` (`@worker-mcp.guard ...`), spawning the script against a temp repo with a `bobbin.yaml`. Cover the worker-guard delta scenarios "Allowed server", "Server not listed", "Other tool of a listed server", "Invalid config", "Conductor uses any MCP server" and "Git check error". The existing git cases must still pass, and so must `test/packaging/hooks.test.js` with the new matcher.
- [x] 3.2 Update the README's guard section: workers may call only the MCP entries in `bobbin.yaml`, the check fails closed, and it limits which tools are called, not what they do. Also say that Bobbin never edits Claude Code settings: the user adds permission rules and MCP servers.

  In `docs/design.md`:
  - §4: setup shows permission rules instead of writing them, and the installer only runs `claude plugin` commands;
  - §7: the `worker-guard` row and the worker row (inherits MCP, `disallowedTools`).

  Verify that `grep -n "settings.json" docs/design.md README.md` finds no sentence saying Bobbin writes it, and that the README text matches the worker-guard "Declared limits" requirement.

## 4. Integration check
Story: integration
Paths: README.md, docs/design.md
Depends: worker, guard

- [x] 4.1 Run `node --test` from the repo root. Verify every test passes, including `test/packaging/inventory.test.js` with the new `plugin/lib/mcp.js`.
- [x] 4.2 Prepare a stable copy of `plugin/` outside the repo, and a scratch git repo with a `bobbin.yaml` whose `mcp` lists one configured server. Run `claude -p --plugin-dir <copy>`, asking it to start `bobbin:bobbin-worker` and have it call one tool of the allowed server and one tool of another configured server.

  Verify from the worker transcript under `~/.claude/projects/` that:
  - the allowed call ran;
  - the other call was blocked with the guard's reason;
  - the worker had no `WebFetch`, `WebSearch` or `Agent` tool.

  Record the observed worker tool list in `docs/design.md` §18.
