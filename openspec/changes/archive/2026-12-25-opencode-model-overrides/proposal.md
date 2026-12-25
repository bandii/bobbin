# Proposal

## Why

OpenCode users must remap Claude model aliases instead of choosing a model for each role. OpenCode parsing also lives in the Claude plugin, although it belongs to the OpenCode host.

## What Changes

- Accept `worker`, `escalator` and `fixer` as direct model overrides in the top-level `opencode.models` map.
- Move OpenCode model parsing out of the Claude plugin and into the OpenCode package. Claude ignores host-owned config blocks.
- Prefer a role override over an alias mapping when OpenCode starts a worker.
- Keep existing alias mappings as a fallback, so current configurations need no migration.
- Keep component `models` and their alias strength rules unchanged. Add no component-specific OpenCode overrides.
- Check role overrides and only the alias mappings that remain in use.
- Preserve full model references and escalation information in OpenCode reports.
- Update setup, scan guidance and user documentation for the role overrides.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-config`: OpenCode model entries can override a role directly, alias mappings remain valid, and Claude ignores host-owned blocks.
- `opencode-host`: Worker dispatch uses role overrides, and reports understand them.

## Impact

- The Claude config validator loses OpenCode parsing and keeps only shared and Claude behavior.
- The OpenCode package gains the model parser and a config reader, with their tests.
- OpenCode host checks, worker prompts, session reports and their tests.
- OpenCode setup and scan prompts, with their Claude prompt twins reviewed.
- User documentation and configuration examples.
- No new dependency, state store, runner or background process.
