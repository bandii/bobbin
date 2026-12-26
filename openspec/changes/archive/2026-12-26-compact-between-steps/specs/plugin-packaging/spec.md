# plugin-packaging Specification

## ADDED Requirements

### Requirement: Hooks module is optional
The plugin SHALL contain at most one hooks module, `hooks/compact.js`, for the compaction of the session. No guard SHALL depend on it: `verify-gate`, `worker-guard` and `archive-gate` SHALL stay command hooks. On a Claude Code that does not support or allow hooks modules, every other part of the plugin SHALL work as before. The module SHALL NOT read or write files, start programs or use the network.

#### Scenario: Module not loaded
- **WHEN** Claude Code 2.1.280, or an organization policy, does not load the hooks module
- **THEN** the three guards still run, and every Bobbin command works

#### Scenario: Module and guards together
- **WHEN** a Claude Code that supports hooks modules loads the plugin
- **THEN** the module and the three command hooks are active in the same session
