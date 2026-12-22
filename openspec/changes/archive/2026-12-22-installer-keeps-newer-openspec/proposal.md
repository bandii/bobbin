# Proposal

## Why

The installer treats every `openspec` version other than the tested one the same way. It offers `npm install -g @fission-ai/openspec@<tested>`, and with `--yes` it runs that command without asking. So a user with a newer OpenSpec, for example 2.5.0 when 2.4.1 is tested, gets a silent downgrade. `/bobbin:setup` already treats a newer version as usable and only warns.

## What Changes

- When the installed `openspec` is newer than the tested version, the installer leaves it alone, also with `--yes`. It does not ask and does not run the npm command.
- The table marks the item as newer, for example `NEWER, found 2.5.0, tested 2.4.1`. The summary lists it in the "NOT AS TESTED" block with the npm command for the user who wants the tested version.
- A newer `openspec` does not change the exit code.
- An older `openspec` keeps today's behavior: the installer offers the tested version, and `--yes` installs it.
- `docs/quick-start.md` says that the installer keeps a newer OpenSpec.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `installer`: a newer `openspec` is reported and kept, never replaced.

## Impact

- Code: the `openspec` item and the summary in `install/install.js`.
- Tests: `test/install/install.test.js`.
- Docs: `docs/quick-start.md`.
- No change to `/bobbin:setup` or to `tested-versions.json`.
