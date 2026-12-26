# Tasks

## 1. Total rows only for several models

Story: totals
Paths: plugin/lib/report-markdown.js, test/lib/report-markdown.test.js
Acceptance: a source or story with one model has one row in the token tables

- [x] 1.1 In `plugin/lib/report-markdown.js`, let `tokenRows` add the `total` row only for two or more models. Change the existing tests that expect the row for one model. Verify in `test/lib/report-markdown.test.js` with `@report-worker-effort one model has no total row` and `@report-worker-effort two models have one total row`, each for both tables. Then run `node --test test/lib/*.test.js test/packaging/*.test.js` and `node --test test/export/*.test.js`.

## 2. Calculate the rows

Story: context-use
Paths: plugin/lib/context-use.js, test/lib/context-use.test.js
Acceptance: plain records give the rows of the table with their uses, failures, sizes and shares

- [x] 2.1 Add `plugin/lib/context-use.js` with the path rules and the program of a shell command, as in design.md. Verify in `test/lib/context-use.test.js` with `@report-worker-effort paths of worktrees and changes are joined`, `@report-worker-effort a file outside the repository has no row` and `@report-worker-effort a shell command shows only its program`. Cover Windows and POSIX paths, a leading `cd`, a variable assignment and a quoted program.
- [x] 2.2 Add `contextUse` with the shares. Verify with `@report-worker-effort the starting context counts for every call`, `@report-worker-effort an early result weighs more than a late one` and `@report-worker-effort a compaction ends the share of a result`, with the numbers of the spec scenarios.
- [x] 2.3 Add the failures, the limits and the order. Verify with `@report-worker-effort small rows appear only when they fail`, `@report-worker-effort shell failures are not counted` and `@report-worker-effort at most five tools and five files per role`. Then run `node --test test/lib/*.test.js test/packaging/*.test.js`.

## 3. Read the data from Claude Code

Story: claude-data
Depends: context-use
Paths: plugin/lib/transcripts.js, plugin/lib/report.js, test/lib/transcripts.test.js, test/lib/report.test.js
Acceptance: the records of a change and of all runs hold contexts, resets and results, and `compute` returns the rows

- [x] 3.1 In `plugin/lib/transcripts.js`, add `contexts`, `resets` and `results` to the worker and session records. Verify in `test/lib/transcripts.test.js` with `@report-worker-effort a record holds its tool results once per call ID` and `@report-worker-effort a compact boundary is a reset`.
- [x] 3.2 Add `findAllRuns(dir)`. Verify with `@report-worker-effort findAllRuns finds the workers of every change`: two sessions with workers of two changes, one session without a worker, and one with another subagent type.
- [x] 3.3 In `plugin/lib/report.js`, let `compute` return `contextUse`, and `MISSING` when no session is found. Add `computeAll` and `collectAll` with the counts and dates. Verify in `test/lib/report.test.js` with `@report-worker-effort compute uses the workers of the change only` and `@report-worker-effort computeAll counts workers, changes, sessions and dates`. Then run `node --test test/lib/*.test.js test/packaging/*.test.js`.

## 4. Print the table and all runs

Story: claude-report
Depends: totals, claude-data
Paths: plugin/lib/report-markdown.js, plugin/scripts/report.js, test/lib/report-markdown.test.js, test/packaging/report.test.js
Acceptance: `report.js <change>` prints the table, and `report.js --all` prints it over all runs

- [x] 4.1 In `plugin/lib/report-markdown.js`, render the table as in design.md, and add `renderAll`. Verify in `test/lib/report-markdown.test.js` with `@report-worker-effort the table shows both roles`, `@report-worker-effort a role without rows is named in one line`, `@report-worker-effort missing sessions show missing` and `@report-worker-effort a report without the data has no section`.
- [x] 4.2 In `plugin/scripts/report.js`, add `--all`. Exit 0 with the report or with the message that no run was found. Exit 2 with the usage when a change name or `--save` is next to it. Verify in `test/packaging/report.test.js` with `@report-worker-effort --all prints all runs` and `@report-worker-effort --all refuses a change name and --save`. Then run `node --test test/lib/*.test.js test/packaging/*.test.js`.

## 5. Same table in OpenCode, and the command

Story: opencode
Depends: claude-report
Paths: export/opencode/lib/session-report.js, test/export/report.test.js, plugin/commands/report.md, export/opencode/commands/report.md, test/export/prompt-fingerprints.json, test/packaging/report.test.js
Acceptance: the OpenCode tool prints the same table as Claude Code, and both commands accept `--all`

- [x] 5.1 In `export/opencode/lib/session-report.js`, add `contexts`, `resets` and `results` to the records, as in the table of design.md. Verify in `test/export/report.test.js` with `@report-worker-effort equal sessions give the same table on both hosts`. The test writes one run in both forms, reads it with both readers and compares the rendered section.
- [x] 5.2 Add the view over all runs, and the input `all` of the tool. Make `change` optional. Answer with an error when both or none are given, or when `save` is next to `all`. Verify with `@report-worker-effort all reads only parents of worker sessions` and `@report-worker-effort the tool needs a change or all`.
- [x] 5.3 In `plugin/commands/report.md`, change the argument hint to `<change> [--save] | --all` and describe `--all`. Change the twin in `export/opencode/commands/report.md`: call the tool with `all: true` for `--all`. Then update the fingerprint in `test/export/prompt-fingerprints.json`. Verify with `node --test test/export/*.test.js`.

## 6. Documentation

Story: docs
Depends: opencode
Paths: README.md, export/opencode/README.md, docs/quick-start.md, docs/design.md, docs/privacy-and-safety.md
Acceptance: a user finds what each row means, what to do about it, and which data the report shows

- [x] 6.1 In `docs/quick-start.md`, add the section "What the report tells you" with the table of actions from design.md. Say that most tokens are cache reads, which cost less than new input. Verify with `node --test test/packaging/docs.test.js`.
- [x] 6.2 Add `/bobbin:report --all` to the command tables of `README.md` and `export/opencode/README.md`. In `docs/design.md`, describe the table, its limits and what it leaves out, for both hosts. Verify with `node --test test/packaging/docs.test.js`.
- [x] 6.3 In `docs/privacy-and-safety.md`, name the new data in both paragraphs about the report: tool names, program names, file paths inside the repository and the size of tool results. Say that no arguments and no contents are shown. Verify with `node --test test/packaging/docs.test.js` and a manual read.
