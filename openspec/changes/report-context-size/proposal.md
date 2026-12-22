# Proposal

## Why

Most tokens of a run are the session context, which the model reads again at each step. In this repository the conductor read about 80k to 90k tokens per step, mostly descriptions of plugins, skills and MCP tools that the run never uses. The user can shrink this context, but today nothing shows its size or how to make it smaller.

## What Changes

- `/bobbin:report` shows a new section "Context per step". For the conductor and for the workers it shows the number of model calls, the smallest context and the average context of a call.
- The context of a call is its input tokens plus its cache writes plus its cache reads.
- When the smallest conductor context is above 50,000 tokens, the report adds a tip. The tip says how many tokens each step re-reads, and tells the user to turn off plugins and MCP servers that the run does not need (`/plugin`, `/mcp`) before the next run.
- The saved report (`--save`) holds the same section.
- Bobbin changes no settings. The tip only tells the user what to do.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `run-report`: a new section with the context per step, and the tip.

## Impact

- `plugin/lib/transcripts.js`: count calls and their context sizes per transcript.
- `plugin/lib/report.js`: add up the numbers for the conductor and the workers.
- `plugin/lib/report-markdown.js`: render the section and the tip.
- The change `epic-land` also changes `transcripts.js` and `report.js`. Run this change first and merge it, then run `epic-land`.
