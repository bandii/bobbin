# Design

## Context

See proposal.md for the motivation. The `mcp` allow-list (archived change `2026-12-18-worker-mcp`) already solves the same problem for MCP tools, and this change copies its shape:

- `validate-config.js` reads the top-level `mcp` list into `config.mcp`. A component's `mcp` gives a warning.
- `worker-guard.js` runs on `PreToolUse` with the matcher `Bash|mcp__.*`. It returns at once for calls that are not from the worker (`input.agent_type`). The MCP check reads `bobbin.yaml` from the main checkout with `loadGateConfig` and fails closed.
- `epic-prepare.js` writes a `## MCP` section into every brief (`mcpLine`).
- `setup.js` builds the shown permission rules in `neededRules(config)`, with `permissionRules(config.mcp)` for MCP.
- `bobbin-worker.md` has no `tools` line, and its `disallowedTools` lists `Agent, WebFetch, WebSearch, NotebookEdit, Skill`.

The planning skill (`plugin/skills/planning/SKILL.md`) runs in the main session, not in a worker. Step 4 ("Read") already reads `bobbin.yaml`.

The `Skill` tool takes the skill name in `tool_input.skill`. Examples: `db-migration` and `my-plugin:api-style`.

The installed Compound Engineering plugin (version 3.32.2) was checked for this design:
- `ce-debug` works inline.
- `ce-simplify-code` starts reviewer subagents where it can, and otherwise runs the reviews inline. A worker has no `Agent` tool, so it runs inline there.
- `ce-doc-review` starts reviewer subagents.
- `ce-work`, `ce-commit`, `ce-commit-push-pr` and `lfg` commit, push or open pull requests.

## Goals / Non-Goals

**Goals:**
- Let workers call the skills the human lists, and no others.
- Let the human name skills for the planning step.
- Never let a worker call a Bobbin skill.
- Show, with Compound Engineering, how another plugin's skills are used with Bobbin, without a code dependency on it.

**Non-Goals:**
- Lists per component, or separate lists for the escalator and the fixer. One `worker` list applies to every worker, the escalator and the fixer, as with `mcp`.
- Enforcing the `planning` list. Planning runs in the main session, which the guard never checks.
- Lists for the conductor or `/bobbin:go`.
- Wildcards such as `my-plugin:*`. Exact names only.
- Checks on what an allowed skill does. The git guard and the gate still apply to the worker, but not to a skill that runs in its own subagent (see Risks).
- Installing or checking for Compound Engineering. The example only documents it.

## Decisions

1. **A `skills` map with two lists, exact names.** `skills.worker` and `skills.planning` each hold names as the `Skill` tool takes them, for example `db-migration` or `my-plugin:api-style`. Both keys are optional. The guard compares the name as a whole string. Alternatives:
   - One flat list for workers (the first draft of this change). Rejected: it leaves no place for the planning list, and the change is not released yet, so the shape can still change for free.
   - Wildcards per plugin (`my-plugin:*`). Rejected: a plugin can ship skills that commit or push, and exact names keep the list easy to read.

2. **Worker list enforced, planning list advisory.** The worker runs as a subagent with its own `agent_type`, so the guard can check its calls. The planning step runs in the main session, which may already call any skill; a hook there would also block the human. So the `planning` list only tells the planning step which skills to use. The docs say so plainly.

3. **Validation.** `skills` must be a map whose only keys are `worker` and `planning`. A plain list fails with a hint: `skills: [a]` gives "write `skills: { worker: [a] }`". An unknown key such as `conductor` fails. In each list, allowed characters are letters, digits, `-`, `_`, `.`, `:` and `/`. The `/` is there for directory-scoped names such as `apps/web:deploy`. An entry that starts with `/` is the slash-command form and fails with a hint: `/db-migration` gives "write `db-migration`". An entry that starts with `bobbin:` fails in both lists. A component's `skills` gives the warning `component-skills`, like `component-mcp`. Error code: `bad-skills`. Add `skills` to `TOP_KEYS`. The parsed result is `config.skills = { worker: [...], planning: [...] }`, with empty lists when missing.

4. **Helpers in `plugin/lib/skills.js`.** Three functions:
   - `isBobbinSkill(name)` is true for a name that starts with `bobbin:`.
   - `isAllowed(list, name)` is false for a Bobbin skill, and otherwise true when the list holds the name.
   - `permissionRules(list)` returns `Skill(<name>)` for each entry.

   Alternative: put them in `mcp.js`. Rejected: that file is only about MCP tool names.

5. **Guard: one hook, wider matcher.** The matcher in `hooks.json` becomes `Bash|mcp__.*|Skill`. `worker-guard.js` gets `checkSkill(input)`, built like `checkMcp`, which tests the name against `config.skills.worker`. It fails closed and checks `bobbin:` first, so that the reason is right even when the config cannot be read. Reasons:
   - Bobbin skill: "Workers never run Bobbin skills (`<name>`). Finish with RESULT: blocked if you need it."
   - Not listed: "Workers may not call the skill `<name>`. The skills allowed in bobbin.yaml are: a, b." Or: "bobbin.yaml allows no skills for workers." Then: "If you need this skill, finish with RESULT: blocked and name `<name>`."

   An empty or missing `tool_input.skill` is blocked, because it does not match the list.

6. **Brief: a `## Skills` section after `## MCP`.** The text is "You may use these skills with the Skill tool: a, b." or "You may use no skills." The escalator and the fixer get the same brief, so they get the same section.

7. **Worker agent.** Remove `Skill` from `disallowedTools`. Add rule 9: "Use only the skills the conductor lists. A hook blocks every other skill. A skill does not lift these rules: if it says to commit, leave the changes uncommitted." The rules of the worker always win over the text of a skill.

8. **Planning skill.** Step 4 ("Read") also reads `skills.planning`. A new line in step 5 says: when the list is not empty, the planning step may call those skills while it rewrites `tasks.md`, for example to review the change's documents. A skill does not lift the planning rules: it still edits only `tasks.md`, never edits `bobbin.yaml` and never commits. When the list is empty, the planning step calls no skills, as today.

9. **Setup rules.** `neededRules(config)` adds `permissionRules` of both lists, without duplicates.

10. **Compound Engineering example.** `docs/examples/compound-engineering.md` shows:
    ```yaml
    skills:
      worker: [compound-engineering:ce-debug, compound-engineering:ce-simplify-code]
      planning: [compound-engineering:ce-doc-review]
    ```
    It says why each skill fits its role, why `ce-work`, `ce-commit`, `ce-commit-push-pr` and `lfg` stay out (they commit, push or open pull requests, which the worker rules forbid), and that `ce-doc-review` belongs to planning because it starts subagents. It names the Compound Engineering version checked (3.32.2) and tells the reader to check a skill again after an update. Bobbin has no code that knows about Compound Engineering.

## Risks / Trade-offs

- **A skill tells the worker to commit or push.** → The git guard blocks the command. Rule 9 tells the worker to ignore such steps.
- **A skill runs in its own subagent (`context: fork`, or a skill that starts subagents).** That subagent has another `agent_type`, so `worker-guard` does not check its git or MCP calls. → Accepted gap, documented in the README next to the `PowerShell` gap. The boundary stays the conductor's diff check, which rejects files outside the story's paths. The README and the example advise listing only skills that run inline for workers. A worker has no `Agent` tool, which closes the common path.
- **The planning list is not enforced.** → Accepted: the main session is the human's own session. The planning skill text still limits what it edits.
- **A large skill costs tokens in every worker that calls it.** → The human chooses the list. Bobbin does not load a skill into the brief; the worker calls it only when needed.
- **A Compound Engineering update changes how a skill behaves.** → The example names the version it was checked against. Bobbin does not depend on it.
- **The `Skill` input field may have another name in some Claude Code version.** → The guard blocks a call without `tool_input.skill`, so the guard fails closed. Manual check 1 confirms the field name.

## Migration Plan

None. Without `skills` in `bobbin.yaml`, every skill call from a worker is blocked, so behavior stays the same. Before, the worker did not have the tool. Now the guard blocks the call.

## Manual checks

Run these after the epic is merged and before the archive. Use a scratch git repo with `bobbin.yaml`, a project skill `.claude/skills/hello/SKILL.md` that tells the agent to create `hello.txt`, and `claude -p --plugin-dir <stable copy of plugin/>`.

1. Allowed skill: set `skills: { worker: [hello] }` and run a change with one story whose paths include `hello.txt` and whose text says "use the hello skill". Confirm in the transcript that the worker called `Skill` with `hello`, and that the guard let it pass.
2. Skill not listed: set `skills: { worker: [] }` and run the same change. Confirm that the guard blocked the call with the "allows no skills" reason.
3. Bobbin skill: in the story text, tell the worker to call `bobbin:report`. Confirm that the guard blocked the call with the "never run Bobbin skills" reason.
4. Permission rule: without `Skill(hello)` in the allow rules, confirm whether the worker's call prompts or is denied. Then add `Skill(hello)` and confirm that the call runs without a prompt.
5. Compound Engineering: with Compound Engineering installed, use the example's `skills` map and a story with a failing test. Confirm that the worker can call `compound-engineering:ce-debug`, and that a call to `compound-engineering:ce-commit` is blocked as not listed.
6. Planning list: with `skills: { planning: [compound-engineering:ce-doc-review] }`, run the planning step on a change with invalid stories. Confirm that it names the skill and may call it, and that it still edits only `tasks.md`.
