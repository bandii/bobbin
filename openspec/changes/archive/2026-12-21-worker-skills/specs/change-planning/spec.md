## ADDED Requirements

### Requirement: Planning skills from the config
The planning step SHALL read the `skills.planning` list of `bobbin.yaml` (see project-config). It MAY call the listed skills while it makes the stories valid, and it SHALL call no other skills. With an empty or missing list it SHALL call no skills.

#### Scenario: Planning skill listed
- **WHEN** `bobbin.yaml` sets `skills: { planning: [compound-engineering:ce-doc-review] }` and the planning step runs
- **THEN** the planning step may call `compound-engineering:ce-doc-review` to review the change's documents

#### Scenario: No planning list
- **WHEN** `bobbin.yaml` has no `skills.planning` list
- **THEN** the planning step calls no skills

### Requirement: Planning skills keep the planning rules
A skill called by the planning step SHALL NOT lift the planning rules: the planning step still edits only `tasks.md`, never edits `bobbin.yaml`, and never commits.

#### Scenario: A skill says to commit
- **WHEN** a listed planning skill tells the agent to commit
- **THEN** the planning step does not commit and asks the human to review and commit, as before

### Requirement: Planning list is advisory
The documentation SHALL say that the `skills.planning` list is not enforced by a hook, because the planning step runs in the main session, which the worker guard never checks.

#### Scenario: Documentation
- **WHEN** a user reads the README section on skills
- **THEN** it says that the `worker` list is enforced and the `planning` list is not
