# Tasks

## 1. Skills setting
Story: config
Paths: plugin/lib/skills.js, plugin/lib/validate-config.js, test/lib/skills.test.js, test/lib/validate-config.test.js
Acceptance: `bobbin.yaml` accepts a top-level `skills` list, validation rejects bad entries as in design decision 2, and `plugin/lib/skills.js` has the helpers of design decision 3

- [ ] 1.1 Create `plugin/lib/skills.js` with `isBobbinSkill(name)`, `isAllowed(list, name)` and `permissionRules(list)` (design decision 3). `isAllowed` returns false for a name that is not a non-empty string, for a `bobbin:` name, and for a list that is not an array.

  Verify with tests in `test/lib/skills.test.js`, named `@worker-skills.config ...`: `isAllowed(['db-migration'], 'db-migration')` is true; `isAllowed(['db-migration'], 'ce-commit')` is false; `isAllowed(['bobbin:report'], 'bobbin:report')` is false; `isAllowed([], 'x')`, `isAllowed(null, 'x')` and `isAllowed(['x'], undefined)` are false; `permissionRules(['a', 'p:b'])` is `['Skill(a)', 'Skill(p:b)']`.
- [ ] 1.2 In `plugin/lib/validate-config.js`, add `skills` to `TOP_KEYS` and read the top-level list into `config.skills` (an empty list when it is missing), as the `mcp` block does. Add the errors with code `bad-skills` and the component warning `component-skills` of design decision 2.

  Verify with tests in `test/lib/validate-config.test.js`, named `@worker-skills.config ...`: `skills: [db-migration, my-plugin:api-style, apps/web:deploy]` is valid and lands in `config.skills`; no `skills` gives `config.skills` equal to `[]`; `skills: db-migration`, `skills: [""]`, `skills: ["a b"]` each fail with `bad-skills`; `skills: [/db-migration]` fails and the message contains `db-migration` without the slash; `skills: [bobbin:conductor]` fails with `bad-skills` and a message that names Bobbin skills; a component with `skills` gives the warning `component-skills`.

## 2. Skill guard
Story: guard
Depends: config
Paths: plugin/hooks/worker-guard.js, plugin/hooks/hooks.json, test/packaging/worker-guard.test.js, test/packaging/hooks.test.js
Acceptance: `worker-guard` checks every worker `Skill` call against the `skills` list, always blocks `bobbin:` skills, fails closed, and leaves main-session calls alone

- [ ] 2.1 In `plugin/hooks/hooks.json`, change the `PreToolUse` matcher to `Bash|mcp__.*|Skill`.

  Verify: in `test/packaging/hooks.test.js`, update the matcher assertion to `'Bash|mcp__.*|Skill'` and add `@worker-skills.guard` to that test's name.
- [ ] 2.2 In `plugin/hooks/worker-guard.js`, add `checkSkill(input)` and call it for `tool_name === 'Skill'` from a worker (design decision 4). Check `bobbin:` first, then load the config with `loadGateConfig` from the main checkout and test the name with `isAllowed` from `plugin/lib/skills.js`. Fail closed on any error. Update the header comment.

  Verify with tests in `test/packaging/worker-guard.test.js`, named `@worker-skills.guard ...`, built like the `@worker-mcp.guard` tests (temp git repo with a `bobbin.yaml`, hook input with `tool_name: 'Skill'` and `tool_input: { skill: <name> }`): a listed skill exits 0; an unlisted skill exits 2 and stderr names the skill and lists the allowed ones; no `skills` list exits 2 with "allows no skills"; `bobbin:conductor` exits 2 with "never run Bobbin skills", even when the list holds it and even when `bobbin.yaml` is invalid; an invalid `bobbin.yaml` exits 2 with the error; a missing `tool_input.skill` exits 2; the main session (no `agent_type`) calling `bobbin:planning` exits 0.

## 3. Worker and brief
Story: worker
Depends: config
Paths: plugin/agents/bobbin-worker.md, plugin/lib/epic-prepare.js, test/packaging/worker.test.js, test/lib/epic-prepare.test.js
Acceptance: the worker agent has the `Skill` tool and rule 9 of design decision 6, and every brief has a `## Skills` section as in design decision 5

- [ ] 3.1 In `plugin/agents/bobbin-worker.md`, remove `Skill` from `disallowedTools` and add rule 9 of design decision 6 after rule 8.

  Verify with tests in `test/packaging/worker.test.js`: rename the test `disallowedTools lists exactly the five tools` to `@worker-skills.worker disallowedTools lists exactly the four tools` and expect `['Agent', 'NotebookEdit', 'WebFetch', 'WebSearch']`; add `@worker-skills.worker body has the skill rule`, which checks that the body says to use only the listed skills, that a hook blocks the others, and that a skill does not lift the rules.
- [ ] 3.2 In `plugin/lib/epic-prepare.js`, add `skillsLine(config)` and push a `## Skills` section right after the `## MCP` section in `buildBrief` (design decision 5).

  Verify with tests in `test/lib/epic-prepare.test.js`, named `@worker-skills.worker ...`, built like the MCP brief tests: with `skills: [db-migration, my-plugin:api-style]` the brief contains `You may use these skills with the Skill tool: db-migration, my-plugin:api-style.`; without `skills` it contains `You may use no skills.`; a fix story's brief contains the same section; `## Skills` comes after `## MCP`.

## 4. Documentation
Story: docs
Paths: docs/design.md, README.md
Acceptance: `docs/design.md` and `README.md` describe the `skills` list, the guard on `Skill` calls and the gap for skills that run in their own subagent

- [ ] 4.1 In `docs/design.md`:
  - In the example config of §5.1, add `skills: [db-migration]   # skills workers may call; default: none` after the `mcp` line.
  - Next to the "MCP for workers" bullet, add a "Skills for workers" bullet: one top-level list of exact names; no list means no skills; `bobbin:` skills are always blocked; a component's `skills` only gives a warning.
  - In the `bobbin-worker` row of §7, drop `Skill` from the removed tools and say that `worker-guard` limits skill calls to the `skills` list.
  - In the `worker-guard` row, add `Skill` to the matcher and describe the skill check, which fails closed.
  - In the permission paragraph of §4, add the `Skill(<name>)` rules.

  Verify: `grep -n "skills" docs/design.md` finds the config example, the bullet, both table rows and the permission paragraph; `grep -n "NotebookEdit\` and \`Skill\`" docs/design.md` finds nothing outside the dated headless-test notes.
- [ ] 4.2 In `README.md`, add a bullet "`worker-guard` and skills" next to the MCP bullet: workers may call only the skills listed under `skills`; `bobbin:` skills are always blocked; the check fails closed; you add `Skill(<name>)` permission rules yourself. In the list of limits, add that the list limits which skills a worker calls, not what they do, and that a skill running in its own subagent is not checked by the guard.

  Verify: `grep -n "skills" README.md` finds both additions.
