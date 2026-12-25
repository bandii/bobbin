# Spec Delta

## ADDED Requirements

### Requirement: OpenCode model map
The config SHALL accept an optional top-level `opencode` map with one optional key, `models`. The `models` map SHALL map existing Claude model aliases to OpenCode references. It SHALL be independent of component `models`, which continue to select aliases for worker, escalator and fixer roles.

#### Scenario: Partial map is valid
- **WHEN** `models.worker` is `sonnet` and `opencode.models` contains only `sonnet: anthropic/claude-sonnet-5-5#high`
- **THEN** validation passes, and the worker role remains the alias `sonnet`

#### Scenario: Unknown OpenCode setting
- **WHEN** the top-level `opencode` map contains a key other than `models`
- **THEN** validation fails and names that key

#### Scenario: Component host map
- **WHEN** a component sets its own `opencode` map
- **THEN** validation fails and says that OpenCode references are top-level only

### Requirement: OpenCode model references are validated
Each key of `opencode.models` SHALL be one of `haiku`, `sonnet`, `opus` or `fable`. Each value SHALL be a non-empty `provider/model` reference with an optional `#variant`, without whitespace or an empty provider, model or variant. Validation SHALL NOT require the model to be installed.

#### Scenario: Full reference
- **WHEN** `opencode.models.opus` is `openai/gpt-6.1-sol#high`
- **THEN** validation passes and preserves the provider, model and variant

#### Scenario: Unknown alias key
- **WHEN** `opencode.models` contains `gpt-4: openai/gpt-4`
- **THEN** validation fails and names the unknown alias key

#### Scenario: Malformed reference
- **WHEN** a mapping value lacks a provider or model, contains whitespace, or ends with an empty `#variant`
- **THEN** validation fails and shows the valid `provider/model#variant` form

#### Scenario: Model not currently installed
- **WHEN** a mapping has valid syntax but OpenCode does not offer that model
- **THEN** file validation still passes, and the OpenCode host reports availability during setup or before a run

### Requirement: Model map is host-specific
Claude Code SHALL ignore `opencode.models`. A missing mapping SHALL NOT make a Claude configuration invalid. OpenCode SHALL require a mapping only for aliases that a setup or run actually uses.

#### Scenario: Claude uses the existing aliases
- **WHEN** a valid config has role aliases and no `opencode.models` entry for them
- **THEN** Claude validation and worker dispatch behave as before

#### Scenario: Unused alias is unmapped
- **WHEN** a config maps only its effective worker, escalator and fixer aliases
- **THEN** OpenCode accepts the config without requiring a reference for every known alias
