# project-scan Specification

## Purpose

Defines how the `bobbin-scan` skill inspects a repository and proposes or updates `bobbin.yaml`, so that setup needs a review and a few answers instead of hand-written configuration.

## Requirements

### Requirement: Detect components from project markers
`bobbin-scan` SHALL find projects by their markers (`*.sln`, `*.csproj`, `package.json`, `pyproject.toml`, `go.mod`) and propose one component per project with `paths`, `tests` and `depends_on`, plus a `repo` component for root files. A .NET test project that references exactly one other project SHALL join that project's component. Tracked files that no project owns SHALL go to the `repo` component with `tests: none`. Detection SHALL run no build or test tool.

#### Scenario: Two projects found
- **WHEN** a repo has `src/Core/Core.csproj` and `web/package.json`
- **THEN** the proposal contains a `core` and a `web` component and a `repo` component for root files

#### Scenario: Project reference becomes dependency
- **WHEN** `Api.csproj` references `Core.csproj`
- **THEN** the proposal lists `core` in `depends_on` of `api`

#### Scenario: Test project joins the tested project
- **WHEN** `test/Core.Tests/Core.Tests.csproj` uses a test framework and references only `src/Core/Core.csproj`
- **THEN** the `core` component owns `test/Core.Tests/**`, its `tests` lists `test/Core.Tests/**`, and no separate `core-tests` component is proposed

#### Scenario: Workspace dependency
- **WHEN** the workspace package `web` lists the workspace package `shared` in its dependencies
- **THEN** the proposal lists `shared` in `depends_on` of `web`

#### Scenario: Every tracked file has an owner
- **WHEN** the proposal is built for a repo with tracked files outside every project, such as `README.md` and `docs/guide.md`
- **THEN** the `repo` component owns them and the config validator gives no unowned-file warning for the proposal

#### Scenario: Validated config with an unowned file
- **WHEN** `scan.js validate` checks a config in which `README.md` belongs to no component
- **THEN** it exits 0 and gives a warning that names `README.md`

### Requirement: Propose verification steps and story filters
For each component `bobbin-scan` SHALL propose `story`, `component` and `full` steps for its detected test framework, using a documented filter per framework that selects the tests of one change by its change tag (for example a trait filter for .NET, a name pattern for Vitest and Jest, a marker for pytest, a subtest pattern for Go), and a matching `test_tagging` note. Before it runs a proposed step on a sample, it SHALL tell the human that it runs the repository's real test command.

#### Scenario: Filter checked on a sample
- **WHEN** a story filter is proposed
- **THEN** the skill runs it with a sample change name and reports whether it selects zero tests and whether the runner exits with success when nothing matches

#### Scenario: Silent success on zero matches
- **WHEN** the runner exits with success for a filter that matches nothing
- **THEN** the skill warns that the verify gate relies on its own check of the story's test files

#### Scenario: Sample run announced
- **WHEN** the skill is about to check a story filter on a sample
- **THEN** it names the command it will run before it runs it

#### Scenario: npm on Windows
- **WHEN** a proposed step starts `npm`
- **THEN** the step also has a `windows` key that starts `npm.cmd` with the same arguments

#### Scenario: Filter uses the change tag
- **WHEN** the scan proposes a story step for a Vitest component
- **THEN** the step filters with `-t` and the pattern `@{change}( |$)`, and the `test_tagging` note asks for `@<change>` followed by a space in the test name

### Requirement: Models left to the human
`bobbin-scan` SHALL propose only the top-level `models` defaults and SHALL NOT set component `models` on its own. It SHALL mention that complex or simple components can get their own models, and add them only when the human asks.

#### Scenario: Human asks for a stronger model
- **WHEN** the human says the `core` component is complex
- **THEN** the proposal gets `models: { worker: opus }` on `core` and nothing else changes

### Requirement: Flag untaggable tests
`bobbin-scan` SHALL report existing tests that cannot carry the change tag and ask how to handle them.

#### Scenario: Framework without tag support
- **WHEN** a component's test framework offers no tag, category or name-based selection
- **THEN** the skill says so and proposes running only `component` steps for that component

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
- **WHEN** the text to check has flow-style values, such as a step `{ name: test, cmd: ["npm", "test", "--", "-t", "@{change}( |$)"] }`
- **THEN** the config validator checks that exact text, with no shell refusal and no rewrite to another style

#### Scenario: Dependency on an existing component
- **WHEN** a new component depends on a project that the existing file owns as `lib`
- **THEN** the new block has `depends_on: [lib]` and the merged text passes the config validator

### Requirement: Hints at the end of the scan
When run on its own, `bobbin-scan` SHALL end with the unlisted MCP servers hint, as defined in project-setup. When setup runs the scan, setup shows them once and the scan does not repeat them.

#### Scenario: Scan on its own
- **WHEN** the user runs `bobbin-scan` directly and a configured MCP server is not in `mcp`
- **THEN** the scan's closing message lists the server

#### Scenario: Scan inside setup
- **WHEN** `/bobbin:setup` runs the scan
- **THEN** the hint appears once, in setup's summary

### Requirement: Story filters match one change only
A story filter proposed by `bobbin-scan` SHALL NOT select tests of a change whose name starts with the change name.

#### Scenario: Longer change name
- **WHEN** the proposed Vitest filter runs for change `add-upload` in a repo with tests tagged `@add-upload` and `@add-upload-v2`
- **THEN** it selects only the tests tagged `@add-upload`
