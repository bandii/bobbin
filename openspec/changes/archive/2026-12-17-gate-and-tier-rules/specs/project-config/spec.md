## MODIFIED Requirements

### Requirement: Components own paths
The config SHALL define components, each with `paths` globs, `tests` globs or `tests: none`, optional `depends_on` component names, optional `models`, and optional `notes`. Every tracked file SHALL belong to at least one component. Paths SHALL use `/` on every platform.

#### Scenario: Unowned file
- **WHEN** validation finds a tracked file that matches no component's paths
- **THEN** it reports the file and the validation fails

#### Scenario: Unknown dependency
- **WHEN** a component lists a `depends_on` name that is not a component
- **THEN** validation fails and names the component and the unknown name

#### Scenario: Dependency cycle
- **WHEN** `depends_on` edges form a cycle
- **THEN** validation fails and lists the components in the cycle

### Requirement: Components selected by changed files
Bobbin SHALL select the steps to run from the files a story actually changed against the epic tip, never from the plan. Tier 1 SHALL use the components that own a changed file. Tier 2 SHALL use those components plus each component that depends on one of them. Both SHALL keep config order.

#### Scenario: Dependent component runs
- **WHEN** a story changes only files owned by `core` and `api` depends on `core`
- **THEN** tier 2 runs the `component` steps of both `core` and `api`

#### Scenario: Owning component only in tier 1
- **WHEN** a story changes only files owned by `core` and `api` depends on `core`
- **THEN** tier 1 runs the `story` steps of `core` only

### Requirement: Limits and models with defaults
The config SHALL accept `retries` (`worker` attempts, `escalator` attempts, `max_failed_verifications` per attempt), top-level `models` (`worker`, `escalator`, `fixer`; defaults `sonnet`, `opus`, `opus`) and `parallel` (`max_workers`). Missing values SHALL fall back to documented defaults. Any other key under `parallel` SHALL be reported as an unknown setting.

#### Scenario: Defaults apply
- **WHEN** `parallel` is absent
- **THEN** the ceiling is 3 workers

#### Scenario: Negative limit
- **WHEN** `max_workers` is zero or negative
- **THEN** validation fails

#### Scenario: Old full-run interval
- **WHEN** `parallel` still sets `full_every_merges`
- **THEN** validation warns that the setting is unknown and ignores it, because the full tier runs after every merge

## ADDED Requirements

### Requirement: Every component declares its tests
Each component SHALL set `tests` to a non-empty list of globs, or to `none` for a component that has no tests of its own, such as documentation. Validation SHALL fail for a component that leaves `tests` out or gives an empty list, and the message SHALL offer both forms.

#### Scenario: Tests left out
- **WHEN** component `web` has `paths` and `story` steps but no `tests`
- **THEN** validation fails, names `web`, and says to add `tests` globs or `tests: none`

#### Scenario: Docs component
- **WHEN** component `docs` sets `tests: none`
- **THEN** validation passes, and stories in `docs` need no tagged test

#### Scenario: Empty list
- **WHEN** a component sets `tests: []`
- **THEN** validation fails the same way as when `tests` is left out
