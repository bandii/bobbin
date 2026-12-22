# Spec Delta

## MODIFIED Requirements

### Requirement: Components own paths
The config SHALL define components, each with `paths` globs, `tests` globs or `tests: none`, optional `depends_on` component names, optional `models`, and optional `notes`. Paths SHALL use `/` on every platform. A tracked file that matches no component's paths SHALL NOT fail validation. Only `/bobbin:setup` and `bobbin-scan` SHALL check all tracked files, and they SHALL report unowned files as a warning. A story cannot change an unowned file, because story paths must lie in a component.

#### Scenario: Unowned file
- **WHEN** setup or `bobbin-scan` validates the config and finds a tracked file that matches no component's paths
- **THEN** it warns, names the file, says that stories cannot change it, and the validation passes

#### Scenario: Unowned file during a run
- **WHEN** `assets/logo.png` is tracked, no component owns it, and `/bobbin:go` or `/bobbin:run` loads the config
- **THEN** the config is valid and no warning about the file is shown

#### Scenario: Unknown dependency
- **WHEN** a component lists a `depends_on` name that is not a component
- **THEN** validation fails and names the component and the unknown name

#### Scenario: Dependency cycle
- **WHEN** `depends_on` edges form a cycle
- **THEN** validation fails and lists the components in the cycle
