# Proposal

## Why

`/bobbin:report` shows 0 failed verifications for this repository, but its transcripts hold at least three. The report looks for a sentence that Claude Code writes around the gate's message, and Claude Code moved that message into a tool result. Both hosts also miss the last block of a worker, because its text is different.

## What Changes

- The verify gate adds one marker line to every block that it counts. The marker holds the agent ID and the failure number.
- The report counts the markers of a worker, wherever the host stores them. It no longer depends on the words or the place that the host chooses.
- The last block, which tells the worker that its budget is used up, also counts.
- OpenCode uses the same marker, also when the gate itself fails with an error.
- Runs from before this change show no failed verifications, because their transcripts hold no marker.

The worker prompt does not change. The gate writes the marker, not the worker.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `verify-gate`: every counted block carries a marker line.
- `run-report`: failed verifications are counted from the markers.
- `opencode-host`: gate errors carry the marker, and the OpenCode report counts markers.

## Impact

- `plugin/lib/gate-marker.js` (new), `plugin/lib/gate.js` and `plugin/lib/transcripts.js`.
- `export/opencode/lib/idle-gate.js` and `export/opencode/lib/session-report.js`.
- The tests of these files, and `docs/design.md`.
- No prompt, configuration, dependency or state file changes.
- The open change `opencode-model-overrides` also changes `session-report.js`, `test/export/report.test.js` and `docs/design.md`. See design.md for the order.
