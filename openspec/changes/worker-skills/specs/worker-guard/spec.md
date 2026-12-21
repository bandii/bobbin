## MODIFIED Requirements

### Requirement: Applies to workers only
The guard SHALL act on `Bash` tool calls, on MCP tool calls (`mcp__<server>__<tool>`) and on `Skill` tool calls only when the hook input identifies the Bobbin worker through `agent_type`. Calls from the main session SHALL always be allowed.

#### Scenario: Conductor commits
- **WHEN** the main session runs `git commit`
- **THEN** the guard allows it

#### Scenario: Conductor uses any MCP server
- **WHEN** the main session calls `mcp__slack__send_message`
- **THEN** the guard allows it, whatever `bobbin.yaml` lists

#### Scenario: Conductor uses any skill
- **WHEN** the main session calls the skill `bobbin:planning`
- **THEN** the guard allows it, whatever `bobbin.yaml` lists

## ADDED Requirements

### Requirement: Skill calls limited to the allow-list
The guard SHALL allow a worker's `Skill` call only when the skill name matches an entry of the `skills.worker` list in the main checkout's `bobbin.yaml` exactly (see project-config). Every other skill call from a worker SHALL be blocked with a reason that names the skill, lists the allowed entries, and tells the worker to finish with `RESULT: blocked` if it needs the skill.

#### Scenario: Allowed skill
- **WHEN** `skills.worker` is `[db-migration]` and a worker calls the skill `db-migration`
- **THEN** the call is allowed

#### Scenario: Skill not listed
- **WHEN** `skills.worker` is `[db-migration]` and a worker calls the skill `ce-commit`
- **THEN** the call is blocked and the reason lists `db-migration`

#### Scenario: No list
- **WHEN** `bobbin.yaml` has no `skills.worker` list and a worker calls any skill
- **THEN** the call is blocked and the reason says that `bobbin.yaml` allows no skills for workers

### Requirement: Bobbin skills always blocked
The guard SHALL block every `Skill` call of a worker whose skill name starts with `bobbin:`, even when `bobbin.yaml` is invalid, so a worker cannot start a run, plan stories or write `bobbin.yaml`.

#### Scenario: Worker starts a run
- **WHEN** a worker calls the skill `bobbin:conductor`
- **THEN** the call is blocked and the reason says that workers never run Bobbin skills

### Requirement: Skill check fails closed
When the skill check itself fails, for example because `bobbin.yaml` cannot be read or is invalid, the guard SHALL block the worker's `Skill` call and show the error.

#### Scenario: Invalid config
- **WHEN** the main checkout's `bobbin.yaml` has a YAML error and a worker calls a skill
- **THEN** the call is blocked and the reason shows the error

### Requirement: Declared limits for skills
The documentation SHALL say that the guard limits which skills a worker calls, not what an allowed skill does. It SHALL say that a skill that runs in its own subagent is not the Bobbin worker, so the guard does not check that subagent's calls. It SHALL say this gap is accepted and that the boundary is the conductor's diff check.

#### Scenario: Documentation
- **WHEN** a user reads the plugin README
- **THEN** it lists the skill gaps next to the git and MCP gaps and says why they are accepted
