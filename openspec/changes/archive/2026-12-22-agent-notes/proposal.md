# Proposal

## Why

A human cannot give the conductor instructions in `bobbin.yaml`. The top-level `notes` go only into the workers' briefs. A note such as "review the epic branch with skill X before you say it is ready" therefore reaches the wrong agent.

Skills have a second problem. A worker may call a skill only when `skills.worker` lists it. A human who wants to write "use `ce-debug` when a test fails" must name the skill in two places. A note is the natural place, because it also says when and why to use the skill.

## What Changes

- `notes` in `bobbin.yaml` gets three roles:
  - `overall`: for the conductor, the planning step and every worker.
  - `worker`: for every worker, the escalator and the fixer.
  - `conductor`: for the conductor only.
- Each role takes text or a pointer `{ file: <path> }` to a prompt file. The text can name skills and files.
- The short form stays valid. `notes: <text>` and `notes: { file: <path> }` mean `overall`.
- **Behavior change:** the overall notes now also reach the conductor and the planning step. Today only workers get them.
- `epic.js start` returns the conductor's notes, and the conductor follows them. Notes add steps. They do not lift Bobbin's rules.
- **Behavior change:** `skills.worker` becomes an opt-in limit. Without it, a worker may call any skill except `bobbin:*`. With it, the guard enforces the list as today. `skills: { worker: [] }` allows no skills.
- Without `skills.planning`, the planning step may call the skills that the overall notes name. With the list, it uses only the listed skills, as today.
- `/bobbin:setup` reminds the human to add a `Skill(<name>)` permission rule for each skill that a note names.
- `docs/design.md`, `README.md` and the existing Compound Engineering page describe the new behavior.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-config`: `notes` accepts the three roles, and `skills.worker` is an opt-in limit.
- `epic-execution`: worker briefs carry the overall and worker notes, and the conductor follows the overall and conductor notes.
- `worker-guard`: without `skills.worker`, every skill except `bobbin:*` passes.
- `change-planning`: the planning step reads the overall notes and may use the skills they name.
- `project-setup`: setup tells the human about permission rules for skills named in notes.

## Impact

- Code: a new `plugin/lib/notes.js`, `plugin/lib/validate-config.js`, `plugin/lib/epic-prepare.js`, `plugin/lib/epic-start.js`, `plugin/hooks/worker-guard.js`.
- Prompts: `plugin/agents/bobbin-worker.md`, `plugin/skills/conductor/SKILL.md`, `plugin/skills/planning/SKILL.md`, `plugin/commands/setup.md`.
- Docs: `docs/design.md`, `README.md`, `docs/examples/compound-engineering.md`.
- Compatibility: every valid `bobbin.yaml` stays valid, except one with an empty `skills.worker:` key, which now fails with a hint. A repository without `skills.worker` gets a looser guard. To keep the old behavior, set `skills: { worker: [] }`.
