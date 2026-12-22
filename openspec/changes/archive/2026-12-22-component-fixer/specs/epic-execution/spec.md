# Spec Delta

## ADDED Requirements

### Requirement: Fixer warning at the start of a run
At the start of a run, the epic script SHALL report the "same fixer twice" warnings of the config validator (see project-config), and the conductor SHALL show them. The run SHALL continue.

#### Scenario: Same fixer on both levels
- **WHEN** component `api` and the top level both set `fixer: opus` and the user runs `/bobbin:run add-upload`
- **THEN** the conductor shows the warning that names `api` and `opus`, and the run starts

## MODIFIED Requirements

### Requirement: Model choice per story
The conductor SHALL take a story's worker and escalator models from the components its `Paths` fall in, using each component's `models` with the top-level `models` as fallback. When the components give different models, it SHALL use the strongest of them. Fix stories SHALL use the fixer models as epic-lock describes. The conductor SHALL pass the model to each worker it starts and say which model it chose.

#### Scenario: Story in one component
- **WHEN** a story's paths lie in `core` and `core` sets `models: { worker: opus }`
- **THEN** its worker starts with `opus`

#### Scenario: Story across components
- **WHEN** a story's paths lie in `web` (worker `haiku`) and `api` (worker `sonnet`)
- **THEN** its worker starts with `sonnet`
