# Spec Delta

## MODIFIED Requirements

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
