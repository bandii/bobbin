# Proposal

## Why

The report shows how many tokens a run took, but not what used them. In this repository, 44% of the tokens that workers processed were their starting context, and no single file was above 3%. A user who sees only totals cannot know that, and may shorten the wrong thing.

The token tables also repeat themselves: they add a `total` row after every single model row.

## What Changes

- `/bobbin:report <change>` gets one new table, "What fills the context". For the workers and for the conductor it shows the starting context, the tools and the files. Each row has the number of uses, the failures, the tokens of one use and the share of the role's context.
- The table shows only rows that matter: 1% or more of the context, or three or more failures.
- `/bobbin:report --all` shows the same table over all runs that the host still has.
- The quick start explains what a user can do about each kind of row.
- The table shows no file outside the repository, because such a path can hold a user name. It shows the program of a shell command, not its arguments.
- The tables "Tokens" and "Tokens per story" show a `total` row only when it adds up two or more models.
- Both hosts get the same table, the same tool names and `--all`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `run-report`: the new table, its limits, the view over all runs, and the rule for `total` rows.
- `opencode-host`: the same table from OpenCode sessions.

## Impact

- `plugin/lib/context-use.js` (new), `transcripts.js`, `report.js`, `report-markdown.js` and `plugin/scripts/report.js`.
- `export/opencode/lib/session-report.js`.
- The prompt `commands/report.md` on both hosts, and its fingerprint.
- `README.md`, `export/opencode/README.md`, `docs/quick-start.md`, `docs/design.md` and `docs/privacy-and-safety.md`. The privacy page changes, because the report now shows file paths and program names.
- No configuration, dependency, log or state file changes.
- Run this change after `opencode-model-overrides` and `gate-block-marker`. They change the same files.
