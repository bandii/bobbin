# Design

## Context

See proposal.md for the problem. The current state:

- `decide()` in `plugin/lib/gate.js` builds the reason of every counted block in its inner `fail()`. OpenCode calls the same function.
- `gateError()` in `export/opencode/lib/idle-gate.js` counts a block on its own when the gate throws.
- `workerRecord()` in `plugin/lib/transcripts.js` counts user messages that start with `Stop hook feedback:`. `workerRecord()` in `export/opencode/lib/session-report.js` counts user messages that start with `verify-gate (failed check`.
- Claude Code 2.1.353 stores the reason in the result of the `SubagentHandback` tool. The result is JSON text, so each quote in the reason is escaped.
- The hook's `agent_id` is the name of the transcript: agent `a279450f128861049` writes `agent-a279450f128861049.jsonl`. In OpenCode it is the session ID.

## Goals / Non-Goals

**Goals:**
- Make the count depend only on text that Bobbin writes.
- Keep one definition of the marker for both hosts.

**Non-Goals:**
- Counting the blocks of old runs.
- Recording which check failed. The reason already says it, and the report does not show it.
- Marking blocks that do not count toward the budget. These are the ones where the repository is not found, or where the Claude Code hook itself crashes.
- A log or a state file.

## Decisions

**Marker form.** One line, directly after the first line of the reason:

```
verify-gate (failed check 1 of 3):
[bobbin-gate-block agent=a279450f128861049 failure=1]
story step "test" failed (exit 1) for add-upload.parser. Output tail:
```

- The line has no quote and no backslash, so JSON escaping does not change it.
- It stands near the top, because a host that shortens long output more often keeps the start.
- The agent ID gets the same character replacement as the name of the count file.
- Alternative: a JSON object. Rejected, because the escaped quotes differ per host and per nesting level.

**One shared module.** `plugin/lib/gate-marker.js` exports `marker(agentId, failure)` and `countMarkers(records, agentId)`. The export copies `plugin/lib/` when it is packed, so both hosts share it.

**Search the whole transcript.** `countMarkers` turns each record into JSON text and searches that text. It does not look at the type of the record. It puts the failure numbers in a set, so a copy of the same message counts once.

- Alternative: also read tool results, next to user messages. Rejected, because the next move of the host breaks it again.
- Alternative: keep the count file after a pass. Rejected, because it turns scratch data into a log, and cleanup removes it.

**No fallback to the old wording.** Two rules would need a rule to prevent double counts. Claude Code deletes old transcripts after 30 days by default, so the gap closes on its own there.

**Count file.** The field `last` keeps the plain reason, without the marker.

## Risks / Trade-offs

- [A host stops storing the message of the hook] → The count becomes 0 again. A test holds a real sample of the Claude Code form, and the manual check below finds a new form after a host upgrade.
- [Old runs show 0 failed verifications] → The proposal says so. Saved reports do not change.
- [OpenCode removes messages at a compaction] → Blocks before it are not counted. The report already names compacted sessions.
- [`opencode-model-overrides` changes the same files] → Its epic branch already exists. Finish and merge that change first, then start this one.

## Manual checks

Run these after the epic is merged and before the archive. Use a stable copy of the plugin, not a worktree.

1. In a scratch repository with a Bobbin change of one story, add a story step that fails on its first call and passes after that. Run `claude -p "/bobbin:run <change>" --plugin-dir <stable copy>`. Then run `/bobbin:report <change>` and confirm one failed verification.
2. Do the same with `opencode run` and the packed OpenCode package.
