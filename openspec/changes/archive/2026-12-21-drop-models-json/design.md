# Design

## Context

See proposal.md for the reasons. `models.json` has four uses today:

| Use | Where | Needs |
|---|---|---|
| Reject unknown model names | `validate-config.js` | names |
| Pick or compare the stronger model | `epic-start.js`, `validate-config.js`, `report.js` | order |
| Find a worker's alias when its metadata has no model | `transcripts.js` | model IDs |
| Estimate the cost | `report.js`, `report-markdown.js` | model IDs and prices |

## Goals / Non-Goals

**Goals:**

- No data in the plugin that a new model version makes wrong.
- One list of model names, used everywhere.

**Non-Goals:**

- Accepting full model IDs, such as `claude-opus-5-6`, in `bobbin.yaml`.
- Changing which model runs a story.

## Decisions

### 1. The order is a constant in `plugin/lib/models.js`

`models.js` gets `const ALIASES = ['haiku', 'sonnet', 'opus', 'fable']`. It exports `ALIASES`, `isKnown(alias)`, `rank(alias)` and `stronger(a, b)`. `loadModels`, `MODELS_FILE`, `aliases()` and `prices` go away, and so does the `models` parameter of the other functions. No caller passes a different list.

Alternative: keep `models.json` with names only. Rejected: a file and a loader for four words.

### 2. The report shows tokens and no cost

`cost()` is removed from `report.js`. Story rows keep `usage` and lose `cost`. `totals.tokens` becomes `{ conductor: { usage }, workers: { usage }, all: { usage } }`. `prices_date` and `models` leave the data of `compute` and `collect`.

In `report-markdown.js`:

- The section `## Estimated cost (...)` becomes `## Tokens`.
- The `Cost` column goes away in both token tables.
- The table gets one `total` row per model after the `conductor` and `workers` rows, from `totals.tokens.all`.
- Without a conductor session the section says `Tokens: missing (no conductor session found).`

Alternatives:

- **List every version with its price.** Rejected: each release still needs an edit, or new runs show `unknown`.
- **Use the newest known price for a new version.** Rejected: a wrong number looks as certain as a right one. Opus 5 cost $5/$25 and Opus 5.5 costs $4/$20.
- **Use the cost Claude Code records in the transcript.** Rejected: it covers the whole session, not only the run.

### 3. The alias comes from the family name in the model ID

`transcripts.js` uses the worker's metadata first, as today. Without it, the code looks for an alias as a whole word in the model IDs of the worker. For example, `claude-opus-5-6` gives `opus`. This also works for IDs with a prefix, such as `us.anthropic.claude-opus-5-6`. If nothing matches, the model stays `null`. When several aliases match, the weakest wins, as today.

## Risks / Trade-offs

- [The user no longer sees what a run cost] → The tokens per model stay, and prices are public.
- [A new model family, or a new order of strength, needs a plugin release] → This is already so today, and it is rare.
- [Active changes edit the same files: `agent-notes` edits `validate-config.js` and the conductor skill, `scan-merged-validate` edits `scan.js`] → The edits are in other parts of these files. Run the changes one after the other.

## Migration Plan

Users do nothing. When this change is archived, also remove "estimated cost" from the Purpose of `openspec/specs/run-report/spec.md`, because a delta cannot change a Purpose.

## Manual checks

Use a scratch repo with a finished run, and `claude -p` with `--plugin-dir` pointing at a stable copy of the plugin.

1. Prompt: `/bobbin:report <change>`. Confirm that the report has a `## Tokens` section with `conductor`, `workers` and `total` rows, and no dollar amount.
