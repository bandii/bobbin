# Tasks

## 1. Marker in the gate and in the Claude Code report

Story: marker
Paths: plugin/lib/gate-marker.js, plugin/lib/gate.js, plugin/lib/transcripts.js, test/lib/gate-marker.test.js, test/lib/gate.test.js, test/lib/transcripts.test.js
Acceptance: every counted block carries the marker, and the Claude Code report counts each block once, also inside a tool result

- [x] 1.1 Add `plugin/lib/gate-marker.js` with `marker(agentId, failure)` and `countMarkers(records, agentId)`, as in design.md. Verify in `test/lib/gate-marker.test.js` with `@gate-block-marker counts a marker inside escaped JSON text`, `@gate-block-marker counts the same failure once` and `@gate-block-marker ignores the marker of another agent`. The last test also covers an agent ID that starts with the ID of the worker.
- [x] 1.2 In `plugin/lib/gate.js`, let `fail()` put the marker after the first line of both reasons: the normal one and the one for a used-up budget. Keep the marker out of the field `last`. Verify in `test/lib/gate.test.js` with `@gate-block-marker every counted block carries its failure number`, with a budget of 3 and three failures, and `@gate-block-marker the count file keeps the plain reason`.
- [x] 1.3 In `plugin/lib/transcripts.js`, count `gateBlocks` with `countMarkers` and the agent ID from the name of the transcript file. Remove the match on `Stop hook feedback:`. Change the existing test `@report findRuns reads workers, story, result, model and gate blocks` to use markers. Verify in `test/lib/transcripts.test.js` with `@gate-block-marker findRuns counts a block in a SubagentHandback result`. Its entry has the form of Claude Code 2.1.353: a `tool_result` whose text is JSON with `success: false` and a `message` that holds `Stop hook feedback:` and the reason. Then run `node --test test/lib/*.test.js test/packaging/*.test.js`.

## 2. Marker in OpenCode

Story: opencode
Depends: marker
Paths: export/opencode/lib/idle-gate.js, export/opencode/lib/session-report.js, test/export/verify-gate.test.js, test/export/report.test.js, docs/design.md
Acceptance: the OpenCode report counts every counted block of a worker session, also the last one and errors of the gate

- [x] 2.1 In `export/opencode/lib/idle-gate.js`, let `gateError()` put the marker after the error message in both of its texts. Keep the marker out of the field `last`. Verify in `test/export/verify-gate.test.js` with `@gate-block-marker an error of the gate carries the marker`.
- [x] 2.2 In `export/opencode/lib/session-report.js`, count `gateBlocks` with `countMarkers` and the session ID. Remove the match on `verify-gate (failed check`. Change the fixture of `test/export/report.test.js` to use the marker. Verify there with `@gate-block-marker the last block of a used-up budget counts`.
- [x] 2.3 In `docs/design.md`, say in the section about the verify gate that each counted block carries a marker, and show one. In the table of "Session reports", change the source of "Failed verifications" to the markers. Verify with `node --test test/packaging/docs.test.js`, then run `node --test test/export/*.test.js`.
