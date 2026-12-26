# Tasks

## 1. Pause line and setting

Story: pause-line
Paths: plugin/lib/pause.js, plugin/lib/go.js, plugin/lib/validate-config.js, test/lib/pause.test.js, test/lib/go.test.js, test/lib/validate-config.test.js
Acceptance: the go script returns the pause line at `commit` and `review` only, and a saved report does not send the flow back to `commit`

- [x] 1.1 Add `plugin/lib/pause.js` with `pauseLine`, `isPauseLine` and the text of what to keep, as in design.md. Verify in `test/lib/pause.test.js` with `@compact-between-steps each step has its line`, `@compact-between-steps only the last line counts` and `@compact-between-steps the short line asks for no compaction`. Cover Markdown marks around the line and empty lines after it.
- [x] 1.2 In `plugin/lib/validate-config.js`, accept `compact` with the default `true`, and refuse other values. Verify in `test/lib/validate-config.test.js` with `@compact-between-steps compact defaults to true` and `@compact-between-steps compact must be true or false`.
- [x] 1.3 In `plugin/lib/go.js`, add `pauseLine` to the results `commit` and `review`, and `savedReport` to `review` and `archive`. Leave `bobbin-report.md` of the change out of `uncommitted`. Verify in `test/lib/go.test.js` with `@compact-between-steps only commit and review have a pause line`, `@compact-between-steps compact false gives the short line`, `@compact-between-steps a saved report does not ask for a commit` and `@compact-between-steps savedReport tells whether the file exists`. Then run `node --test test/lib/*.test.js test/packaging/*.test.js`.

## 2. Compaction in Claude Code

Story: claude-compact
Depends: pause-line
Paths: plugin/hooks/compact.js, plugin/hooks/hooks.json, test/packaging/compact.test.js, test/packaging/hooks.test.js, test/packaging/inventory.test.js, openspec/config.yaml
Acceptance: the module asks for one compaction after a pause line, and the three guards stay registered as before

- [ ] 2.1 Add `plugin/hooks/compact.js` with the hook `turn.complete`, as in design.md. Verify in `test/packaging/compact.test.js`: import the module, register it with a fake `on` and call the hooks with a fake `$`. Use `@compact-between-steps a pause line starts one compaction`, `@compact-between-steps a worker or another last line starts none` and `@compact-between-steps a refused compaction does not throw`.
- [ ] 2.2 Add the hook `session.compact`. Verify with `@compact-between-steps the instructions keep the user's text`, `@compact-between-steps the list is added once` and `@compact-between-steps a session without Bobbin is not changed`.
- [ ] 2.3 Verify with `@compact-between-steps the module agrees with lib/pause.js` that both accept and refuse the same lines and use the same text of what to keep.
- [ ] 2.4 Name the module under `modules` in `plugin/hooks/hooks.json`. Keep the command hooks. Add the file to the inventory test. Verify in `test/packaging/hooks.test.js` with `@compact-between-steps the module stands next to the three guards`.
- [ ] 2.5 In the context of `openspec/config.yaml`, say that hooks are Node scripts, except the optional hooks module `plugin/hooks/compact.js`. Verify with `openspec validate --all`, then run `node --test test/lib/*.test.js test/packaging/*.test.js`.

## 3. Compaction in OpenCode

Story: opencode-compact
Depends: pause-line
Paths: export/opencode/lib/compact.js, export/opencode/index.ts, test/export/compact.test.js
Acceptance: the plugin asks for one compaction after a pause line in a main session, and a host without the feature still runs Bobbin

- [x] 3.1 Add `export/opencode/lib/compact.js` with the hook `experimental.idle`, as in design.md. Verify in `test/export/compact.test.js` with a fake `ctx`: `@compact-between-steps a pause line starts one compaction`, `@compact-between-steps background work or a worker session starts none` and `@compact-between-steps a failed compaction is not repeated for the same message`.
- [x] 3.2 Add the hook `compaction`. Verify with `@compact-between-steps the summary is told what to keep` and `@compact-between-steps a session without Bobbin is not changed`.
- [x] 3.3 Register it in `export/opencode/index.ts` after the verify gate. Verify with `@compact-between-steps a host without compaction registers nothing and does not fail` and `@compact-between-steps the verify gate stays registered`. Then run `node --test test/export/*.test.js`.

## 4. Prompts of both hosts

Story: prompts
Depends: claude-compact, opencode-compact
Paths: plugin/commands/go.md, export/opencode/commands/go.md, plugin/skills/conductor/SKILL.md, export/opencode/skills/conductor/SKILL.md, test/packaging/go.test.js, test/export/prompts.test.js, test/export/prompt-fingerprints.json
Acceptance: both `go` commands end the call at the pause points with the line of the script, and save the report before it

- [ ] 4.1 In `plugin/commands/go.md`, let the steps `commit` and `review` end the call with `pauseLine` as the last line, without a question. At `review`, save the report first, as in design.md. At `archive`, offer the report only when `savedReport` is false. Update the lists of steps that end the call or check again, and the text about answers that no longer exist. Verify in `test/packaging/go.test.js` with `@compact-between-steps the command names pauseLine and savedReport`.
- [ ] 4.2 Make the same change in `export/opencode/commands/go.md`, with the tool `bobbin_host_report` for the report. Verify in `test/export/prompts.test.js` with `@compact-between-steps the OpenCode command names pauseLine and savedReport`.
- [ ] 4.3 In both conductor skills, add what the conductor does after a compaction, as in the spec `session-compaction`. Then update the fingerprints of both prompts in `test/export/prompt-fingerprints.json`. Verify with `node --test test/export/*.test.js` and `node --test test/lib/*.test.js test/packaging/*.test.js`.

## 5. Documentation

Story: docs
Depends: prompts
Paths: docs/quick-start.md, docs/design.md, docs/privacy-and-safety.md, README.md, export/opencode/README.md
Acceptance: a user knows when Bobbin compacts, how to switch it off, and what to do after an interruption

- [ ] 5.1 In `docs/quick-start.md`, update "Commit the plan" and "Review and archive": type `/bobbin:go` again after the commit and after the merge. Add the table of interruptions in short form, and say when a new session is cheaper. Verify with `node --test test/packaging/docs.test.js`.
- [ ] 5.2 In `docs/design.md`, describe the pause points, the setting `compact`, the hooks module and the OpenCode hooks. Update the section about `/bobbin:go` and the limits of the OpenCode report. Verify with `node --test test/packaging/docs.test.js`.
- [ ] 5.3 In `docs/privacy-and-safety.md`, say that Bobbin starts the host's own compaction, which sends the conversation to the model you already use, and that `/bobbin:go` saves the report without a question. In both READMEs, name the feature in one line. Verify with `node --test test/packaging/docs.test.js` and a manual read.
