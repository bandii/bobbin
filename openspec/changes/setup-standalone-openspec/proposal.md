# Proposal

## Why

`/bobbin:setup` accepts a standalone OpenSpec CLI, because it checks only the version. When that CLI is older than the tested version, setup offers only the npm command. That command adds a second copy, and the order of `PATH` decides which one runs.

The text of setup also contradicts itself. Section 1 says to stop when any item is missing. Section 2 says to offer the install of a missing `openspec`.

## What Changes

- For an older standalone CLI, setup names `openspec install <tested version>` as the way to update it. The user runs it.
- Setup warns that the npm command adds a second copy next to the standalone CLI.
- **Bug fix:** section 1 stops only for Git and Node.js. A missing `openspec` and missing skills go on to section 2, as the main spec already requires.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-setup`: a new requirement for an older standalone OpenSpec CLI.

## Impact

- Command text: `plugin/commands/setup.md`.
- Tests: `test/packaging/setup.test.js`.
- No script, installer or dependency changes.
