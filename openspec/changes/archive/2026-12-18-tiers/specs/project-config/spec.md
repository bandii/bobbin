## MODIFIED Requirements

### Requirement: Components selected by changed files
Bobbin SHALL select the steps to run from the files a story actually changed against the epic tip, never from the plan. Tier 1 SHALL use the components that own a changed file. Tier 2 SHALL use those components plus each component that directly depends on one of them; a component that depends on them only through another component SHALL be left to the full run. Both SHALL keep config order.

#### Scenario: Dependent component runs
- **WHEN** a story changes only files owned by `core` and `api` depends on `core`
- **THEN** tier 2 runs the `component` steps of both `core` and `api`

#### Scenario: Owning component only in tier 1
- **WHEN** a story changes only files owned by `core` and `api` depends on `core`
- **THEN** tier 1 runs the `story` steps of `core` only

#### Scenario: Indirect dependent not in tier 2
- **WHEN** a story changes only files owned by `core`, `api` depends on `core` and `web` depends on `api`
- **THEN** tier 2 runs the `component` steps of `core` and `api` only, and `web` is covered by the full run
