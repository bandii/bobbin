# Proposal

## Why

`/bobbin:report` is still a placeholder, so a human cannot see what a run cost or how well it went. The conductor now runs changes and Claude Code records every session and worker transcript, so all the data the `run-report` spec needs exists. This change implements that spec.

## What Changes

- **Report script** `plugin/scripts/report.js <change> [--save]`. It prints the report as Markdown, changes no file without `--save`, and keeps no state. Like `tier.js` and `epic.js`, it is a thin script over library modules:
  - `plugin/lib/transcripts.js` finds this repository's Claude Code transcripts, the conductor sessions of a change, and their worker transcripts. It reads tokens per model, gate blocks, questions, fix stories and full-run results from them.
  - `plugin/lib/report.js` combines the transcripts with `tasks.md`, git (`Story:` commits) and the story worktrees into the story rows and run totals, and computes the estimated cost from `models.json`.
  - `plugin/lib/report-markdown.js` renders the report, including what is missing.
- **`/bobbin:report`** (`plugin/commands/report.md`) runs the script and shows its output instead of the placeholder text.
- **Story line in the worker brief.** The result-block reminder in the brief from `epic.js prepare` now shows the real story ID (`STORY: add-upload.parser`) instead of `STORY: <story-id>`. The report can then link a worker transcript to its story even when the worker ends without a result block.
- **Spec gaps closed** in `run-report`:
  - where the transcripts are, how a conductor session is recognized, and that the brief carries the `STORY:` line;
  - flaky reruns are shown only when the transcript holds the tier result, and are marked "not recorded" otherwise;
  - the report needs a change folder or a conductor transcript, and works from a story worktree too.
- **Docs.** `docs/design.md` §14 describes the sources and the rules for each number. The README status line says the report is implemented.

**Out of scope.** No new log, state file or hook: the report reads only what Claude Code, git and OpenSpec already store. Archived changes (`openspec/changes/archive/...`) are not searched. `/bobbin:setup` and `/bobbin:go` stay placeholders. The conductor skill and the other scripts keep their behavior.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `run-report`: the Sources requirement names the transcript location, conductor session detection and the `STORY:` line in the brief; the Story numbers requirement allows "not recorded" for flaky reruns; the Report command requirement says what happens when the command runs from a worktree.

## Impact

- New: `plugin/scripts/report.js`, `plugin/lib/transcripts.js`, `plugin/lib/report.js`, `plugin/lib/report-markdown.js` and their tests.
- Changed: `plugin/commands/report.md`, `plugin/lib/epic-prepare.js` (one line of the brief), `test/packaging/inventory.test.js`, `README.md`, `docs/design.md`.
- No new dependencies. The script uses Node built-ins, `git` and the existing `models.js`, `stories.js` and `epic-start.js` helpers.
- Reads `~/.claude/projects/` (or `CLAUDE_CONFIG_DIR/projects/`). It writes only `openspec/changes/<change>/bobbin-report.md`, and only with `--save`.
