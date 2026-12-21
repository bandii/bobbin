# Spec Delta

## MODIFIED Requirements

### Requirement: Review before writing
`bobbin-scan` SHALL show the proposal to the human and write `bobbin.yaml` only after approval. For an existing file it SHALL show only the differences and keep the human's notes and values unless told otherwise. It SHALL add to an existing file as text, and SHALL NOT rewrite the whole file, so comments and formatting stay as they are.

#### Scenario: Existing config
- **WHEN** `bobbin.yaml` exists and the scan finds a new project
- **THEN** only the new component is proposed as an addition, and nothing else in the file changes

#### Scenario: Not approved
- **WHEN** the human declines the proposal
- **THEN** no file is written

#### Scenario: Comments kept
- **WHEN** an existing `bobbin.yaml` has comments and the human approves a new component
- **THEN** the written file has every earlier line unchanged, comments included, plus the new component block

#### Scenario: Nothing new
- **WHEN** `bobbin.yaml` exists and every project the scan finds is already owned by a component
- **THEN** the skill reports that the file is up to date and writes nothing

#### Scenario: Flow-style components map
- **WHEN** the existing `bobbin.yaml` has its `components:` map in flow style, such as `components: { api: { paths: ["src/**"], tests: none } }`
- **THEN** the scan reports the style as `flow`, and the skill shows the new component blocks for the human to paste and does not edit the file

### Requirement: Asks questions in the session
`bobbin-scan` SHALL run in the main session so it can ask about anything it cannot infer. It SHALL check the proposal with the config validator before it shows it, and SHALL validate the written file with the config validator before finishing. For an existing file, the checked proposal SHALL be the merged text: the file's current text plus the new component blocks, as they will be written.

#### Scenario: Ambiguous test command
- **WHEN** a component has two plausible test commands
- **THEN** the skill asks which one to use before proposing the steps

#### Scenario: Invalid proposal not shown
- **WHEN** the config validator reports an error for the proposal, such as a tracked file in no component
- **THEN** the skill fixes the proposal or asks the human before it shows the proposal for approval

#### Scenario: Merged text checked before writing
- **WHEN** `bobbin.yaml` exists and the merged text fails the config validator, for example with a dependency cycle between an existing component and a new one
- **THEN** the skill fixes the blocks or asks the human before it shows them, and the file on disk stays unchanged

#### Scenario: Flow-style YAML checked
- **WHEN** the text to check has flow-style values, such as a step `{ name: test, cmd: ["npm", "test", "--", "-t", "@{id}"] }`
- **THEN** the config validator checks that exact text, with no shell refusal and no rewrite to another style

#### Scenario: Dependency on an existing component
- **WHEN** a new component depends on a project that the existing file owns as `lib`
- **THEN** the new block has `depends_on: [lib]` and the merged text passes the config validator
