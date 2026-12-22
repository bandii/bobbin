# Design

## Context

In `install/install.js`, the `openspec` check returns `other-version` for any version that is not the tested one. `main` puts every required `command` item that is not `ready` into the fix list, so `other-version` gets the npm command, and `--yes` runs it. `/bobbin:setup` (`plugin/lib/setup.js`) already uses a separate `newer` state.

## Goals / Non-Goals

Goals: keep a newer `openspec` in every mode, and say so clearly.

Non-goals: no change to `/bobbin:setup`, to Node.js handling, or to the OpenSpec skills item. No network lookup for the latest OpenSpec.

## Decisions

1. **A new state `newer`.** The `openspec` check returns `newer` when `compareVersions(found, tested) > 0`, and keeps `other-version` for an older version. The `MARK` label is `NEWER`. This matches the state name in `plugin/lib/setup.js`. Alternative: one `other-version` state with a flag. Rejected, because the state already drives the table, the fix list and the exit code.
2. **Not in the fix list.** `main` leaves out rows in state `newer` when it builds the fix list. So no prompt appears and `--yes` runs nothing. During an install run (not `--check`), the installer prints one line, for example `OpenSpec CLI is newer than tested (found 2.5.0, tested 2.4.1); left as it is.`
3. **Not blocking.** `isBlocking` treats `newer` like `other-version`, so the exit code stays 0. The summary still lists the item under "NOT AS TESTED", because it is required and not `ready`.
4. **Fix text.** For a `newer` row, the summary prints `fix: keep it, or install the tested version: npm install -g @fission-ai/openspec@<tested>`.
5. **Older stays as it is.** An older `openspec` is still offered the tested version, and `--yes` installs it. An older OpenSpec can lack commands Bobbin uses, so an upgrade is the safe default.

## Risks / Trade-offs

- [A newer OpenSpec breaks Bobbin] → The summary shows the tested version and the command that installs it, and `/bobbin:setup` warns again.

## Manual checks

None. The fake environment in `test/install/fake-env.js` covers every path.
