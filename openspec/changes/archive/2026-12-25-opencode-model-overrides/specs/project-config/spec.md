# Spec Delta

## MODIFIED Requirements

### Requirement: OpenCode model map
OpenCode config validation SHALL accept an optional top-level `opencode` map with one optional key, `models`. The `models` map SHALL accept direct overrides for the `worker`, `escalator` and `fixer` roles. It SHALL also accept Claude model aliases as fallback mappings. Component `models` SHALL continue to select aliases.

#### Scenario: Role override is valid
- **WHEN** `models.worker` is `sonnet` and `opencode.models.worker` is `anthropic/claude-sonnet-5-5#high`
- **THEN** OpenCode validation passes, and the Claude worker role remains the alias `sonnet`

#### Scenario: Partial map is valid
- **WHEN** `models.worker` is `sonnet` and `opencode.models` contains only `sonnet: anthropic/claude-sonnet-5-5#high`
- **THEN** OpenCode validation passes, and the worker role remains the alias `sonnet`

#### Scenario: Unknown OpenCode setting
- **WHEN** the top-level `opencode` map contains a key other than `models`
- **THEN** validation fails and names that key

#### Scenario: Component host map
- **WHEN** a component sets its own `opencode` map
- **THEN** validation fails and says that OpenCode references are top-level only

### Requirement: OpenCode model references are validated
OpenCode validation SHALL allow each key of `opencode.models` to be `worker`, `escalator`, `fixer`, `haiku`, `sonnet`, `opus` or `fable`. Each value SHALL be a non-empty `provider/model` reference with an optional `#variant`, without whitespace or an empty provider, model or variant. Validation SHALL NOT require the model to be installed.

#### Scenario: Full role reference
- **WHEN** `opencode.models.worker` is `openai/gpt-6.1-sol#high`
- **THEN** validation passes and preserves the provider, model and variant

#### Scenario: Full reference
- **WHEN** `opencode.models.opus` is `openai/gpt-6.1-sol#high`
- **THEN** validation passes and preserves the provider, model and variant

#### Scenario: Unknown alias key
- **WHEN** `opencode.models` contains `gpt-4: openai/gpt-4`
- **THEN** validation fails and names the unknown key

#### Scenario: Malformed reference
- **WHEN** an override or mapping value lacks a provider or model, contains whitespace, or ends with an empty `#variant`
- **THEN** validation fails and shows the valid `provider/model#variant` form

#### Scenario: Model not currently installed
- **WHEN** an override or mapping has valid syntax but OpenCode does not offer that model
- **THEN** file validation still passes, and the OpenCode host reports availability during setup or before a run

### Requirement: Model map is host-specific
Claude Code SHALL ignore `opencode` blocks and SHALL NOT parse or validate their contents. A missing override or mapping SHALL NOT make a Claude configuration invalid. OpenCode SHALL require a role override or an alias mapping for each role it uses. A role override SHALL cover every use of that role.

#### Scenario: Claude uses the existing aliases
- **WHEN** a valid config has role aliases and no `opencode.models` entries
- **THEN** Claude validation and worker dispatch behave as before

#### Scenario: Claude ignores invalid OpenCode entries
- **WHEN** `bobbin.yaml` has an unknown OpenCode setting or a malformed OpenCode model reference
- **THEN** Claude validation and dispatch behave as before, and OpenCode validation reports the problem

#### Scenario: Role override needs no alias mapping
- **WHEN** `opencode.models.worker` has a valid reference and no worker alias has a mapping
- **THEN** OpenCode accepts the worker role without requiring an alias mapping

#### Scenario: Unused alias is unmapped
- **WHEN** a config maps only its effective worker, escalator and fixer aliases
- **THEN** OpenCode accepts the config without requiring role overrides or references for unused aliases

#### Scenario: Mixed overrides and fallbacks
- **WHEN** a config overrides only `worker` and maps the aliases used by `escalator` and `fixer`
- **THEN** OpenCode accepts the config without mappings for aliases used only by `worker`
