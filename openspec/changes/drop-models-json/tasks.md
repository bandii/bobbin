# Tasks

## 1. Report without cost
Story: report
Paths: plugin/lib/report.js, plugin/lib/report-markdown.js, plugin/commands/report.md, plugin/skills/conductor/SKILL.md, test/lib/report.test.js, test/lib/report-markdown.test.js, test/packaging/report.test.js
Acceptance: the report shows conductor, worker and total tokens per model and no cost, as in design decision 2

- [x] 1.1 In `plugin/lib/report.js`, remove `cost()`, the `cost` fields, `prices_date` and every use of `loadModels` (design decision 2). Call `modelsLib.rank(alias)` without a list, and call `findRuns` without `models`. Do not change `plugin/lib/models.js` or `plugin/lib/transcripts.js` in this story.

  Verify in `test/lib/report.test.js`: remove the four `cost:` tests and the `loadModels` import. Add tests named `@drop-models-json.report ...`: the conductor, worker and total usage of one model are right; a model ID the plugin has never seen keeps its tokens; an attempt with `haiku` and then `sonnet` still counts as escalated; no story row has a `cost` field.
- [x] 1.2 In `plugin/lib/report-markdown.js`, rename the section to `## Tokens`, remove the `Cost` columns, the total cost line and `money`, and add the `total` rows (design decision 2). Correct the header comment.

  Verify in `test/lib/report-markdown.test.js` with tests named `@drop-models-json.report ...`: the text has `## Tokens` and a `total` row with the summed tokens; it has no `$` and no `cost`, in upper or lower case; without a session it says `Tokens: missing`. Update the old tests that expect the cost heading and the `unknown` cost, and remove the `loadModels` import.
- [x] 1.3 Remove "cost" from the description in `plugin/commands/report.md` and from the `/bobbin:report` line in `plugin/skills/conductor/SKILL.md`.

  Verify with a test in `test/packaging/report.test.js`, named `@drop-models-json.report ...`: neither the command file nor the `/bobbin:report` line of the conductor skill contains the word "cost".

## 2. Model list in code
Story: models
Depends: report
Paths: plugin/models.json, plugin/lib/models.js, plugin/lib/transcripts.js, plugin/lib/validate-config.js, plugin/scripts/scan.js, test/lib/models.test.js, test/lib/transcripts.test.js, test/lib/validate-config.test.js, test/packaging/inventory.test.js
Acceptance: `plugin/models.json` is gone, and names, order and the alias of a worker work without it

- [x] 2.1 In `plugin/lib/transcripts.js`, find the alias from the family name in the model ID (design decision 3). Remove the `models` option of `findRuns` and the `modelsData` parameter.

  Verify in `test/lib/transcripts.test.js` with tests named `@drop-models-json.models ...`, each with a worker whose metadata has no model: `claude-opus-5-6` gives `opus`; `us.anthropic.claude-sonnet-5-6` gives `sonnet`; `claude-mystery-9` gives `null`. A worker with `haiku` in its metadata keeps `haiku`.
- [x] 2.2 Reduce `plugin/lib/models.js` to design decision 1 and delete `plugin/models.json`. Remove the `models` option from `plugin/lib/validate-config.js` and from the call in `plugin/scripts/scan.js`. Remove `models.json` from the list in `test/packaging/inventory.test.js`.

  Verify in `test/lib/models.test.js`: replace the test `models.json lists aliases with all prices and a date` with `@drop-models-json.models ...`, which checks the exact order of the four names. In `test/lib/validate-config.test.js`, add a test named `@drop-models-json.models ...`: `worker: gpt-4` fails with `unknown-model`, and the message lists the four names in order. In `test/packaging/inventory.test.js`, add a test named `@drop-models-json.models ...`: `plugin/models.json` does not exist, and no `.js` file in `plugin/` outside `vendor` contains `models.json` or `loadModels`.

## 3. Documentation
Story: docs
Depends: report, models
Paths: README.md, docs/design.md, docs/diagrams.md, docs/quick-start.md, docs/ideas/lessons-learned.md
Acceptance: the docs describe a report with tokens and without cost

- [ ] 3.1 In `docs/design.md`, remove "estimated cost" from the per-run numbers. Replace the **Cost** paragraph with one sentence: the report shows tokens and no cost, because prices change with model releases. Keep the dated spike results as they are, because they record what was measured then.

  Verify: `grep -n "models.json" docs/design.md` finds only the line in the dated results that starts with "**Tokens match.**".
- [ ] 3.2 Remove cost from the report descriptions in `README.md`, `docs/diagrams.md`, `docs/quick-start.md` (feature 8 and the `est. cost` column of the example) and the open question on the report in `docs/ideas/lessons-learned.md`.

  Verify: `grep -n "est. cost" docs/quick-start.md` finds nothing, and `grep -nE "report.*cost" README.md docs/diagrams.md docs/quick-start.md docs/ideas/lessons-learned.md` finds nothing.
