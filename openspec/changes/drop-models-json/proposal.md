# Proposal

## Why

`plugin/models.json` lists exact model IDs with their prices, so it goes out of date with each Claude release. Opus 5.6 and Sonnet 5.6 are out, the file still names 5.5, and the report shows the cost of a 5.6 worker as `unknown`. Only the dollar amounts in the report need this data. Runs use names such as `opus`, and Claude Code picks the version.

## What Changes

- **BREAKING**: `/bobbin:report` no longer shows an estimated cost. It still shows the tokens per model, for each model ID in the transcripts.
- The report shows the total tokens per model, next to the conductor and worker tokens. This replaces the total cost line.
- `plugin/models.json` is deleted. The order `haiku`, `sonnet`, `opus`, `fable` moves into the plugin's code.
- A new version of a known model needs no change in Bobbin. Only a new model name, such as a fifth family, does.

`bobbin.yaml` does not change. The same model names stay valid, and the same typos are rejected.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `run-report`: the estimated cost requirement is removed, and the run totals no longer include it.
- `plugin-packaging`: the model list holds only names in order, without versions, prices or a file of its own.

## Impact

- **Code:** `plugin/lib/models.js`, `report.js`, `report-markdown.js`, `transcripts.js`, `validate-config.js` and `plugin/scripts/scan.js`. `plugin/models.json` is deleted.
- **Texts:** `plugin/commands/report.md`, the conductor skill, `README.md` and `docs/`.
- **Users:** saved reports (`bobbin-report.md`) keep their old cost numbers. New reports have none.
