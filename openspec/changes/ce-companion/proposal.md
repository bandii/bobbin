# Proposal

## Why

Compound Engineering is a Claude Code plugin with skills that fit Bobbin, for example `ce-debug` for a failing test and `ce-code-review` for a finished branch. The installer lists memsearch as an optional companion, but it does not name Compound Engineering. A new user does not learn that the two plugins work together.

## What Changes

- The installer lists Compound Engineering as a second optional companion, with the two commands that install it. It never installs it.
- `docs/design.md` and `README.md` name it as an optional companion and link to `docs/examples/compound-engineering.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `installer`: the default optional companions are memsearch and Compound Engineering.

## Impact

- Code: the `COMPANIONS` list in `install/install.js`.
- Tests: `test/install/summary.test.js`.
- Docs: `docs/design.md`, `README.md`.
- Bobbin gets no dependency on Compound Engineering. The exit code of the installer does not change.
