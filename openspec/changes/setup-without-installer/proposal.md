# Proposal

## Why

A marketplace install copies only the `plugin/` folder. The user has no `install/` folder, but `/bobbin:setup` tells them to run `install/install.ps1` or `install/install.sh`. For example, a user without OpenSpec's skills gets "run install/install.ps1 from the Bobbin repository" and cannot go on. Bobbin will be published soon, so setup must work without the installer.

## What Changes

- Setup names the real command or download page for each missing item. It no longer names the installer.
- Setup offers to install the OpenSpec CLI and OpenSpec's skills. It shows the exact command and runs it only after a yes.
- Setup still does not install Git or Node.js. It shows where to get them and stops.
- Setup says what to do when the check cannot start because Node.js or Git is missing.
- The update hint no longer assumes that the marketplace is named `bobbin`.
- `/bobbin:go` points to `/bobbin:setup` when an OpenSpec skill is missing.

The installer stays as it is. It becomes an optional way to prepare a machine from a clone.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-setup`: the machine check offers to install the OpenSpec items and names no installer; missing skills no longer stop setup; the update hint fits every marketplace.
- `guided-flow`: a missing OpenSpec skill points to `/bobbin:setup`.

## Impact

- Code: `plugin/lib/setup.js` (the `fix` texts).
- Command texts: `plugin/commands/setup.md`, `plugin/commands/go.md`.
- Tests: `test/lib/setup.test.js`, `test/packaging/setup.test.js`, `test/packaging/go.test.js`.
- No new dependency. `bobbin.yaml` and the installer do not change.
- Docs: `README.md`, `docs/quick-start.md` and `docs/design.md` §4 still describe the installer as the only way. They change in the documentation work before publishing.
