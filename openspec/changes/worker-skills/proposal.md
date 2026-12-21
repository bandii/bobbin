# Proposal

## Why

Workers cannot use skills. The `bobbin-worker` agent lists `Skill` in `disallowedTools`. This was not a design decision: when the `worker-mcp` change dropped the agent's `tools` line, it put `Skill` on the block list only to keep the old tool set. Projects keep their know-how in skills, for example a migration recipe or an API style guide, and workers should be able to use them. Today a note in `bobbin.yaml` can only tell a worker to read a skill's `SKILL.md` as a plain file.

## What Changes

- `bobbin.yaml` gets an optional top-level `skills` list, built like the `mcp` list. It names the skills every worker may call, for example `skills: [db-migration, my-plugin:api-style]`. Without the list, workers get no skills, as today.
- The `bobbin-worker` agent no longer lists `Skill` in `disallowedTools`.
- `worker-guard` also runs on `Skill` calls. It allows a worker's skill call only when the skill is on the list. It always blocks Bobbin's own skills (`bobbin:*`), so a worker cannot start a run inside a run.
- Validation rejects bad entries, such as `/db-migration` (slash form) and any `bobbin:` skill.
- The worker brief names the allowed skills, or says that the worker may use no skills.
- The setup spec shows the permission rules for the listed skills.
- `docs/design.md` and `README.md` describe the list and its limits.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-config`: new optional `skills` allow-list and its validation.
- `worker-guard`: the guard also checks `Skill` calls of workers against the list, and blocks `bobbin:*` skills.
- `epic-execution`: the worker instructions name the allowed skills.
- `project-setup`: the shown permission rules include the listed skills.

## Impact

- Code: `plugin/lib/validate-config.js`, a new `plugin/lib/skills.js`, `plugin/hooks/worker-guard.js`, `plugin/hooks/hooks.json`, `plugin/lib/epic-prepare.js`, `plugin/agents/bobbin-worker.md`.
- Tests: `test/lib/`, `test/packaging/worker.test.js`, `test/packaging/worker-guard.test.js`, `test/packaging/hooks.test.js`.
- Docs: `docs/design.md`, `README.md`.
- Compatibility: no breaking change. A `bobbin.yaml` without `skills` behaves as before.
