## MODIFIED Requirements

### Requirement: Story validator
A shared validator SHALL check a change's stories and report problems in plain language. It SHALL fail when a group lacks `Paths`, a change with more than one group has a group without `Story`, a key repeats, a key has the form `fix-<n>` (reserved for the conductor's fix stories), a `Depends` key is unknown, dependencies form a cycle, a path matches no component in `bobbin.yaml`, or a checkbox line sits outside any group. The planning step, the conductor and the hooks SHALL use this validator.

#### Scenario: Missing paths
- **WHEN** a group has a `Story` line but no `Paths` line
- **THEN** validation fails and names the group

#### Scenario: Missing story key in a multi-story change
- **WHEN** a change has two groups and one of them has no `Story` line
- **THEN** validation fails and names that group

#### Scenario: Cycle
- **WHEN** story `a` depends on `b` and `b` depends on `a`
- **THEN** validation fails and lists the cycle

#### Scenario: Path outside every component
- **WHEN** a story's path matches no component in `bobbin.yaml`
- **THEN** validation fails and names the story and the path

#### Scenario: Reserved key
- **WHEN** a group has `Story: fix-1`
- **THEN** validation fails and says that `fix-<n>` keys are reserved for fix stories
