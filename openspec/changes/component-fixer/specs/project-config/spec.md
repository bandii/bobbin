# Spec Delta

## ADDED Requirements

### Requirement: Component fixer needs a top-level fixer
A component MAY set `models.fixer`. When a component sets it, `bobbin.yaml` SHALL also set the top-level `models.fixer`, because that fixer makes the final attempts. Validation SHALL fail when it is not set, and the default SHALL NOT count as set. When no component sets a fixer, the top-level default SHALL apply as before.

#### Scenario: Top-level fixer missing
- **WHEN** component `api` sets `models: { fixer: sonnet }` and the top-level `models` has no `fixer`
- **THEN** validation fails, names `api`, and says to set the top-level `models.fixer`

#### Scenario: Both fixers set
- **WHEN** component `api` sets `models: { fixer: sonnet }` and the top level sets `models: { fixer: opus }`
- **THEN** validation passes without a fixer warning

#### Scenario: No component fixer
- **WHEN** no component sets a fixer and `bobbin.yaml` has no top-level `models`
- **THEN** validation passes and the top-level fixer is `opus`

### Requirement: Same fixer twice
Validation SHALL warn when a component sets the same `fixer` as the top level. The warning SHALL name the component and the model. It SHALL say that the component's attempt is a duplicate and that the same model can repeat the same failed fix. The warning SHALL NOT fail validation or change the attempts.

#### Scenario: Same model on both levels
- **WHEN** component `api` and the top level both set `fixer: opus`
- **THEN** validation passes and warns that `api` runs `opus` one more time before the top-level fixer, which is also `opus`

#### Scenario: Fixer inherited
- **WHEN** component `web` sets no fixer and the top level sets `fixer: opus`
- **THEN** validation gives no fixer warning for `web`
