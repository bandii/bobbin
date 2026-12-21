# Tasks

## 1. Skills setting
Story: config
Paths: plugin/lib/skills.js, plugin/lib/validate-config.js, test/lib/skills.test.js, test/lib/validate-config.test.js
Acceptance: `bobbin.yaml` accepts a top-level `skills` map with `worker` and `planning` lists, validation rejects bad values as in design decision 3, and `plugin/lib/skills.js` has the helpers of design decision 4

- [x] 1.1 Create `plugin/lib/skills.js` with `isBobbinSkill(name)`, `isAllowed(list, name)` and `permissionRules(list)` (design decision 4). `isAllowed` returns false for a name that is not a non-empty string, for a `bobbin:` name, and for a list that is not an array.

  Verify with tests in `test/lib/skills.test.js`, named `@worker-skills.config ...`: `isAllowed(['db-migration'], 'db-migration')` is true; `isAllowed(['db-migration'], 'ce-commit')` is false; `isAllowed(['bobbin:report'], 'bobbin:report')` is false; `isAllowed([], 'x')`, `isAllowed(null, 'x')` and `isAllowed(['x'], undefined)` are false; `permissionRules(['a', 'p:b'])` is `['Skill(a)', 'Skill(p:b)']`.
- [x] 1.2 In `plugin/lib/validate-config.js`, add `skills` to `TOP_KEYS` and read the top-level map into `config.skills = { worker, planning }` (empty lists when missing), as the `mcp` block does. Add the errors with code `bad-skills` and the component warning `component-skills` of design decision 3.

  Verify with tests in `test/lib/validate-config.test.js`, named `@worker-skills.config ...`: `skills: { worker: [db-migration, my-plugin:api-style, apps/web:deploy], planning: [compound-engineering:ce-doc-review] }` is valid and lands in `config.skills`; no `skills` gives `config.skills` equal to `{ worker: [], planning: [] }`; `skills: { planning: [a] }` gives `config.skills.worker` equal to `[]`; `skills: [db-migration]` fails with `bad-skills` and the message contains `worker:`; `skills: { conductor: [a] }` fails with `bad-skills` and names `worker` and `planning`; `skills: { worker: db-migration }`, `skills: { worker: [""] }`, `skills: { worker: ["a b"] }` each fail with `bad-skills`; `skills: { worker: [/db-migration] }` fails and the message contains `db-migration` without the slash; `skills: { worker: [bobbin:conductor] }` and `skills: { planning: [bobbin:run] }` each fail with `bad-skills` and a message that names Bobbin skills; a component with `skills` gives the warning `component-skills`.

## 2. Skill guard
Story: guard
Depends: config
Paths: plugin/hooks/worker-guard.js, plugin/hooks/hooks.json, test/packaging/worker-guard.test.js, test/packaging/hooks.test.js
Acceptance: `worker-guard` checks every worker `Skill` call against `skills.worker`, always blocks `bobbin:` skills, fails closed, and leaves main-session calls alone

- [ ] 2.1 In `plugin/hooks/hooks.json`, change the `PreToolUse` matcher to `Bash|mcp__.*|Skill`.

  Verify: in `test/packaging/hooks.test.js`, update the matcher assertion to `'Bash|mcp__.*|Skill'` and add `@worker-skills.guard` to that test's name.
- [ ] 2.2 In `plugin/hooks/worker-guard.js`, add `checkSkill(input)` and call it for `tool_name === 'Skill'` from a worker (design decision 5). Check `bobbin:` first, then load the config with `loadGateConfig` from the main checkout and test the name against `config.skills.worker` with `isAllowed` from `plugin/lib/skills.js`. Fail closed on any error. Update the header comment.

  Verify with tests in `test/packaging/worker-guard.test.js`, named `@worker-skills.guard ...`, built like the `@worker-mcp.guard` tests (temp git repo with a `bobbin.yaml`, hook input with `tool_name: 'Skill'` and `tool_input: { skill: <name> }`): a skill in `skills.worker` exits 0; an unlisted skill exits 2 and stderr names the skill and lists the allowed ones; a skill listed only in `skills.planning` exits 2; no `skills` map exits 2 with "allows no skills"; `bobbin:conductor` exits 2 with "never run Bobbin skills", also when `bobbin.yaml` is invalid; an invalid `bobbin.yaml` exits 2 with the error; a missing `tool_input.skill` exits 2; the main session (no `agent_type`) calling `bobbin:planning` exits 0.

## 3. Worker and brief
Story: worker
Depends: config
Paths: plugin/agents/bobbin-worker.md, plugin/lib/epic-prepare.js, test/packaging/worker.test.js, test/lib/epic-prepare.test.js
Acceptance: the worker agent has the `Skill` tool and rule 9 of design decision 7, and every brief has a `## Skills` section as in design decision 6

- [ ] 3.1 In `plugin/agents/bobbin-worker.md`, remove `Skill` from `disallowedTools` and add rule 9 of design decision 7 after rule 8.

  Verify with tests in `test/packaging/worker.test.js`: rename the test `disallowedTools lists exactly the five tools` to `@worker-skills.worker disallowedTools lists exactly the four tools` and expect `['Agent', 'NotebookEdit', 'WebFetch', 'WebSearch']`; add `@worker-skills.worker body has the skill rule`, which checks that the body says to use only the listed skills, that a hook blocks the others, and that a skill does not lift the rules.
- [ ] 3.2 In `plugin/lib/epic-prepare.js`, add `skillsLine(config)`, which reads `config.skills.worker`, and push a `## Skills` section right after the `## MCP` section in `buildBrief` (design decision 6).

  Verify with tests in `test/lib/epic-prepare.test.js`, named `@worker-skills.worker ...`, built like the MCP brief tests: with `skills: { worker: [db-migration, my-plugin:api-style] }` the brief contains `You may use these skills with the Skill tool: db-migration, my-plugin:api-style.`; without `skills` it contains `You may use no skills.`; with only `skills: { planning: [doc-review] }` it contains `You may use no skills.` and not `doc-review`; a fix story's brief contains the same section; `## Skills` comes after `## MCP`.

## 4. Planning skills
Story: planning
Depends: config
Paths: plugin/skills/planning/SKILL.md, test/packaging/planning-skill.test.js
Acceptance: the planning skill reads `skills.planning`, may call only those skills, and keeps its rules (design decision 8)

- [x] 4.1 In `plugin/skills/planning/SKILL.md`, extend step 4 ("Read") to read `skills.planning` from `bobbin.yaml`, and add the skills line of design decision 8 to step 5: with a non-empty list the step may call those skills and no others; a skill does not lift the rules (only `tasks.md`, never `bobbin.yaml`, no commit); with no list it calls no skills.

  Verify with tests in a new `test/packaging/planning-skill.test.js`, named `@worker-skills.planning ...`: the skill text mentions `skills.planning`; it says to call no other skills; it says a skill does not lift the rules and names `tasks.md` and commit; it says to call no skills when the list is empty.

## 5. Setup rules
Story: setup
Depends: config
Paths: plugin/lib/setup.js, test/lib/setup.test.js
Acceptance: setup shows one `Skill(<name>)` rule for each entry of `skills.worker` and `skills.planning` (design decision 9)

- [ ] 5.1 In `plugin/lib/setup.js`, extend `neededRules(config)` with `permissionRules` from `plugin/lib/skills.js` for both lists. The existing `Set` removes duplicates.

  Verify with a test in `test/lib/setup.test.js`, named `@worker-skills.setup ...`, built like the MCP rules test: with `skills: { worker: [db-migration, my-plugin:api-style], planning: [my-plugin:api-style, doc-review] }` the rules include `Skill(db-migration)`, `Skill(my-plugin:api-style)` and `Skill(doc-review)`, each once; without `skills` no rule starts with `Skill(`.

## 6. Documentation
Story: docs
Paths: docs/design.md, README.md, docs/examples/compound-engineering.md
Acceptance: `docs/design.md` and `README.md` describe the `skills` map, the guard on `Skill` calls, the advisory planning list and the gap for skills that run in their own subagent, and `docs/examples/compound-engineering.md` holds the example of design decision 10

- [x] 6.1 In `docs/design.md`:
  - In the example config of §5.1, add after the `mcp` line:
    ```yaml
    skills:                    # default: none
      worker: [db-migration]   # skills workers may call; the guard enforces it
      planning: []             # skills the planning step may call; a hint, not enforced
    ```
  - Next to the "MCP for workers" bullet, add a "Skills" bullet: a top-level map with `worker` and `planning` lists of exact names; no list means no skills; `bobbin:` skills can never be listed; the `worker` list is enforced by the guard, the `planning` list is not, because planning runs in the main session; a component's `skills` only gives a warning; see `docs/examples/compound-engineering.md`.
  - In the `bobbin-worker` row of §7, drop `Skill` from the removed tools and say that `worker-guard` limits skill calls to `skills.worker`.
  - In the `worker-guard` row, add `Skill` to the matcher and describe the skill check, which fails closed.
  - In the permission paragraph of §4, add the `Skill(<name>)` rules for both lists.

  Verify: `grep -n "skills" docs/design.md` finds the config example, the bullet, both table rows and the permission paragraph; `grep -n "NotebookEdit\` and \`Skill\`" docs/design.md` finds nothing outside the dated headless-test notes.
- [x] 6.2 In `README.md`, add a bullet "`worker-guard` and skills" next to the MCP bullet: workers may call only the skills listed under `skills.worker`; `bobbin:` skills can never be listed; the check fails closed; the `skills.planning` list only tells the planning step which skills to use and is not enforced; you add `Skill(<name>)` permission rules yourself. In the list of limits, add that the list limits which skills a worker calls, not what they do, and that a skill running in its own subagent is not checked by the guard. Link to `docs/examples/compound-engineering.md`.

  Verify: `grep -n "skills" README.md` finds both additions and the link.
- [x] 6.3 Create `docs/examples/compound-engineering.md` as in design decision 10: the `skills` map, one line per listed skill on why it fits its role, the skills left out (`ce-work`, `ce-commit`, `ce-commit-push-pr`, `lfg`) and why, why `ce-doc-review` is a planning skill, the checked version (3.32.2), and a note that Bobbin has no code that depends on Compound Engineering.

  Verify: the file exists; `grep -n "skills:" docs/examples/compound-engineering.md` finds the map; `grep -c "ce-commit\|lfg\|3.32.2" docs/examples/compound-engineering.md` is at least 3.
