# project-scan Specification

## Purpose

Defines how the `bobbin-scan` skill inspects a repository and proposes or updates `bobbin.yaml`, so that setup needs a review and a few answers instead of hand-written configuration.

## Requirements

### Requirement: Detect components from project markers
`bobbin-scan` SHALL find projects by their markers (`*.sln`, `*.csproj`, `package.json`, `pyproject.toml`, `go.mod`) and propose one component per project with `paths`, `tests` and `depends_on`, plus a `repo` component for root files.

#### Scenario: Two projects found
- **WHEN** a repo has `src/Core/Core.csproj` and `web/package.json`
- **THEN** the proposal contains a `core` and a `web` component and a `repo` component for root files

#### Scenario: Project reference becomes dependency
- **WHEN** `Api.csproj` references `Core.csproj`
- **THEN** the proposal lists `core` in `depends_on` of `api`

### Requirement: Propose verification steps and story filters
For each component `bobbin-scan` SHALL propose `story`, `component` and `full` steps for its detected test framework, using a documented filter per framework (for example a trait filter for .NET, a name pattern for Vitest and Jest, `-k` for pytest, `-run` for Go), and a matching `test_tagging` note.

#### Scenario: Filter checked on a sample
- **WHEN** a story filter is proposed
- **THEN** the skill runs it with a sample ID and reports whether it selects zero tests and whether the runner exits with success when nothing matches

#### Scenario: Silent success on zero matches
- **WHEN** the runner exits with success for a filter that matches nothing
- **THEN** the skill warns that the verify gate relies on its own check of the story's test files

### Requirement: Models left to the human
`bobbin-scan` SHALL propose only the top-level `models` defaults and SHALL NOT set component `models` on its own. It SHALL mention that complex or simple components can get their own models, and add them only when the human asks.

#### Scenario: Human asks for a stronger model
- **WHEN** the human says the `core` component is complex
- **THEN** the proposal gets `models: { worker: opus }` on `core` and nothing else changes

### Requirement: Flag untaggable tests
`bobbin-scan` SHALL report existing tests that cannot carry a story tag and ask how to handle them.

#### Scenario: Framework without tag support
- **WHEN** a component's test framework offers no tag, category or name-based selection
- **THEN** the skill says so and proposes running only `component` steps for that component

### Requirement: Review before writing
`bobbin-scan` SHALL show the proposal to the human and write `bobbin.yaml` only after approval. For an existing file it SHALL show only the differences and keep the human's notes and values unless told otherwise.

#### Scenario: Existing config
- **WHEN** `bobbin.yaml` exists and the scan finds a new project
- **THEN** only the new component is proposed as an addition, and nothing else in the file changes

#### Scenario: Not approved
- **WHEN** the human declines the proposal
- **THEN** no file is written

### Requirement: Asks questions in the session
`bobbin-scan` SHALL run in the main session so it can ask about anything it cannot infer, and SHALL validate the written file with the config validator before finishing.

#### Scenario: Ambiguous test command
- **WHEN** a component has two plausible test commands
- **THEN** the skill asks which one to use before proposing the steps
