## MODIFIED Requirements

### Requirement: Skills in worker instructions
Every worker's instructions SHALL say which skills the worker may use. With a `skills.worker` list (see project-config) they SHALL name its entries as the only skills, or say that the worker may use no skills when the list is empty. Without the list they SHALL say that any skill except `bobbin:` skills is allowed and that the notes say which to use. The escalator and the fixer get the same text. The `skills.planning` list SHALL NOT appear.

#### Scenario: Skills passed
- **WHEN** `bobbin.yaml` sets `skills: { worker: [db-migration, my-plugin:api-style] }`
- **THEN** each worker's instructions name `db-migration` and `my-plugin:api-style` as the only skills it may use

#### Scenario: No worker skills
- **WHEN** `bobbin.yaml` sets `skills: { worker: [] }`
- **THEN** each worker's instructions say it may use no skills

#### Scenario: No worker list
- **WHEN** `bobbin.yaml` has no `skills.worker` list, even when it has a `skills.planning` list
- **THEN** each worker's instructions say it may use any skill except `bobbin:` skills and point to the notes

## ADDED Requirements

### Requirement: Notes in worker instructions
Every worker's instructions SHALL hold the overall notes, the worker notes and the notes of the story's components, in this order. A pointer SHALL become an instruction to read the file in the worker's worktree. The instructions SHALL say that notes do not lift the worker's rules. The conductor notes SHALL NOT appear. The escalator and the fixer SHALL get the same overall and worker notes.

#### Scenario: Worker note names a skill
- **WHEN** `notes.worker` is "Use my-plugin:debug when a test fails"
- **THEN** each worker's instructions hold that text unchanged

#### Scenario: Worker prompt file
- **WHEN** `notes.worker` is `{ file: docs/prompts/worker.md }`
- **THEN** each worker's instructions say to read that file in its worktree

#### Scenario: Conductor note stays out
- **WHEN** `notes.conductor` is set
- **THEN** no worker's instructions hold its text or its path

### Requirement: Conductor follows its notes
At the start of a run the conductor SHALL get the overall notes and then the conductor notes, and SHALL follow them for the whole run. A pointer SHALL become an instruction to read the file in the main checkout. The worker notes SHALL NOT be given to the conductor as its own notes.

#### Scenario: Review before ready
- **WHEN** `notes.conductor` says to run a review skill on the epic branch before the branch is reported as ready
- **THEN** the conductor runs the skill after the last green full run and shows its findings with the report

#### Scenario: No notes
- **WHEN** `bobbin.yaml` has no `notes`
- **THEN** the run works as before

### Requirement: Notes do not lift the conductor's rules
Notes SHALL only add steps or guidance. The conductor SHALL NOT follow a part of a note that removes a check, a merge rule or a question to the human, and SHALL say so. A skill that a note names SHALL NOT lift these rules. Its findings SHALL be shown to the human and SHALL NOT count as a failed attempt.

#### Scenario: Note asks to skip tests
- **WHEN** `notes.conductor` says to skip the full test run
- **THEN** the full run still happens and the conductor says that it did not follow that part

#### Scenario: Named skill is missing
- **WHEN** a note names a skill that is not installed
- **THEN** the conductor says so and continues the run
