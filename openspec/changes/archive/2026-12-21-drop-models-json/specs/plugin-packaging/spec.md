# Spec Delta

## MODIFIED Requirements

### Requirement: Model list
The plugin SHALL hold one list of the Claude Code model aliases Bobbin accepts, ordered from weakest to strongest: `haiku`, `sonnet`, `opus`, `fable`. The list SHALL hold no model versions and no prices. The config validator, the conductor and the report SHALL all use this list.

#### Scenario: Order used
- **WHEN** the conductor must pick the stronger of `haiku` and `sonnet`
- **THEN** it picks `sonnet`, the one listed later

#### Scenario: New version of a known model
- **WHEN** Claude Code starts to use a newer version for the alias `opus`
- **THEN** a `bobbin.yaml` with `worker: opus` stays valid, and the plugin needs no change
