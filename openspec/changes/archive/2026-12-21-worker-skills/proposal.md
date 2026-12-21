# Proposal

## Why

Workers cannot use skills. The `bobbin-worker` agent lists `Skill` in `disallowedTools`. This was not a design decision: when the `worker-mcp` change dropped the agent's `tools` line, it put `Skill` on the block list only to keep the old tool set. Projects keep their know-how in skills, for example a migration recipe or an API style guide, and workers should be able to use them. Today a note in `bobbin.yaml` can only tell a worker to read a skill's `SKILL.md` as a plain file.

Other plugins ship useful skills too. The Compound Engineering plugin has `ce-debug` for failing tests and `ce-doc-review` for plan documents. Bobbin should be able to use such skills without wrapping or depending on the plugin. Compound Engineering becomes the first documented example of using another plugin's skills with Bobbin.

## What Changes

- `bobbin.yaml` gets an optional top-level `skills` map with two lists:
  - `worker`: the skills every worker may call. The guard enforces it, like the `mcp` list. Without it, workers get no skills, as today.
  - `planning`: the skills the planning step is told to use. Planning runs in the main session, so this list is a hint, not a limit.
  For example: `skills: { worker: [db-migration, compound-engineering:ce-debug], planning: [compound-engineering:ce-doc-review] }`.
- The `bobbin-worker` agent no longer lists `Skill` in `disallowedTools`.
- `worker-guard` also runs on `Skill` calls. It allows a worker's skill call only when the skill is on the `worker` list. It always blocks Bobbin's own skills (`bobbin:*`), so a worker cannot start a run inside a run.
- Validation rejects bad entries, such as `/db-migration` (slash form), any `bobbin:` skill, and a plain list in place of the map.
- The worker brief names the allowed skills, or says that the worker may use no skills.
- The planning skill reads the `planning` list and may call those skills.
- `/bobbin:setup` shows the permission rules for both lists.
- A new example, `docs/examples/compound-engineering.md`, shows which Compound Engineering skills fit which role and which to leave out.
- `docs/design.md` and `README.md` describe the lists and their limits.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-config`: new optional `skills` map with `worker` and `planning` lists, and its validation.
- `worker-guard`: the guard also checks `Skill` calls of workers against the `worker` list, and blocks `bobbin:*` skills.
- `epic-execution`: the worker instructions name the allowed skills.
- `change-planning`: the planning step names and may call the `planning` skills.
- `project-setup`: the shown permission rules include the listed skills.

## Impact

- Code: `plugin/lib/validate-config.js`, a new `plugin/lib/skills.js`, `plugin/hooks/worker-guard.js`, `plugin/hooks/hooks.json`, `plugin/lib/epic-prepare.js`, `plugin/lib/setup.js`, `plugin/agents/bobbin-worker.md`, `plugin/skills/planning/SKILL.md`.
- Tests: `test/lib/skills.test.js`, `test/lib/validate-config.test.js`, `test/lib/epic-prepare.test.js`, `test/packaging/worker.test.js`, `test/packaging/worker-guard.test.js`, `test/packaging/hooks.test.js`, `test/lib/setup.test.js`, a new `test/packaging/planning-skill.test.js`.
- Docs: `docs/design.md`, `README.md`, new `docs/examples/compound-engineering.md`.
- Compatibility: no breaking change. A `bobbin.yaml` without `skills` behaves as before. The feature is not released yet, so the plain-list form never shipped.
