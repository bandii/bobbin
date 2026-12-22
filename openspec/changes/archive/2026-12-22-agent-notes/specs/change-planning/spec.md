## MODIFIED Requirements

### Requirement: Planning skills from the config
The planning step SHALL read the `skills.planning` list of `bobbin.yaml` (see project-config). With a list, it MAY call the listed skills while it makes the stories valid, and SHALL call no other skills. Without a list, it MAY call the skills that the overall notes name, and SHALL call no other skills. With an empty list it SHALL call no skills.

#### Scenario: Planning skill listed
- **WHEN** `bobbin.yaml` sets `skills: { planning: [compound-engineering:ce-doc-review] }` and the planning step runs
- **THEN** the planning step may call `compound-engineering:ce-doc-review` to review the change's documents

#### Scenario: No planning list
- **WHEN** `bobbin.yaml` has no `skills.planning` list and the overall notes name no skill
- **THEN** the planning step calls no skills

#### Scenario: Skill named in the overall notes
- **WHEN** `bobbin.yaml` has no `skills.planning` list and `notes.overall` says to check plans with the skill `doc-review`
- **THEN** the planning step may call `doc-review`

## ADDED Requirements

### Requirement: Planning step reads the overall notes
The planning step SHALL read the overall notes of `bobbin.yaml`, including a file they point to, and use them as guidance. It SHALL NOT follow the worker notes or the conductor notes. Notes SHALL NOT lift the planning rules.

#### Scenario: Overall note guides planning
- **WHEN** `notes.overall` says that the API and its client always change together
- **THEN** the planning step takes this into account when it splits the stories

#### Scenario: Conductor note ignored
- **WHEN** `notes.conductor` names a review skill
- **THEN** the planning step does not call it because of that note
