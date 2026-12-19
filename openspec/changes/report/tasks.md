# Tasks

## 1. Story line in the worker brief
Story: brief-id
Paths: plugin/lib/epic-prepare.js, test/lib/epic-prepare.test.js
Acceptance: the brief from `prepare` for `demo.one` ends with the lines `STORY: demo.one`, `RESULT: done | blocked | failed` and `REASON: ...`

- [x] 1.1 Make the result reminder in `plugin/lib/epic-prepare.js` a function of the story ID, so the brief shows `STORY: <the real id>` (design.md decision 5). Fix stories get their fix ID. Verify with `@report.brief-id` tests in `test/lib/epic-prepare.test.js`:
  - a regular story's brief contains `STORY: demo.one` on its own line and no `<story-id>`;
  - a fix story's brief contains `STORY: demo.fix-1`.

  Rename the existing test that matches `STORY: <story-id>` to `@report.brief-id ...` and update its pattern. Every other `@epic-execution` test must still pass (`node --test test/lib/epic-prepare.test.js`).

## 2. Transcript reader
Story: transcripts
Paths: plugin/lib/transcripts.js, test/lib/transcripts.test.js
Acceptance: given a temp projects folder with one conductor session of `demo` and two worker subagents, the reader returns the session with its questions, fix prepares and tier runs, and each worker with its story, model, gate blocks and tokens counted once per message ID

- [x] 2.1 Create `plugin/lib/transcripts.js` with `projectsDir(env)`, `slug(folder)` and `projectDir(main, { env, platform })` per design.md decision 3. Verify with `@report.transcripts` tests in `test/lib/transcripts.test.js`:
  - `D:\repo\bobbin` gives `D--repo-bobbin`, and `/home/a/my.repo` gives `-home-a-my-repo`;
  - `CLAUDE_CONFIG_DIR` replaces `~/.claude`;
  - on `win32` a folder that differs only in letter case is found;
  - a missing folder gives `null` and the path that was tried.
- [x] 2.2 Add `readTranscript(file)` per design.md decision 4: timestamps, usage per full model ID, skip of bad lines and `<synthetic>`. Verify with `@report.transcripts` tests on synthetic JSONL written to a temp folder (never copies of real transcripts):
  - three lines with the same `message.id` count their usage once (delta scenario "Message counted once");
  - two models give two usage entries with input, output, 5m and 1h cache writes and cache reads;
  - a half-written last line is skipped;
  - `start` and `end` are the first and last timestamps.
- [x] 2.3 Add `findRuns(projectDir, change)`, which returns the conductor sessions of the change with their worker records (design.md decisions 3 and 4). Verify with `@report.transcripts` tests:
  - a session is found through a `queue-operation` `/bobbin:run demo`, through a `<command-name>/bobbin:run</command-name>` line, and through a `Skill` call to `bobbin:conductor` with `args` `demo 2`;
  - a session for `/bobbin:run demo-two` does not match `demo`;
  - a subagent whose `.meta.json` has another `agentType` is ignored (delta scenario "Other sessions ignored");
  - a worker's story comes from the `STORY:` line of its brief, and from its final message when the brief has none (delta scenario "Worker without a result block");
  - a brief that also contains the `tasks.md` line `Story: mul` gives `demo.mul`, not `mul`;
  - a retry brief whose failure notes contain the gate's `STORY: <story-id>` format text still gives `demo.mul`;
  - `result` is `done`, `failed`, `blocked` or `none`, and the model alias comes from `.meta.json`;
  - two `Stop hook feedback:` verify-gate messages give `gateBlocks` 2;
  - `AskUserQuestion` uses, `epic.js prepare demo.fix-1` calls and `tier.js full` runs with exit codes from their `<task-notification>` are collected;
  - a tool result holding a tier JSON line with `flaky` is kept in `tierResults`;
  - a session without a `subagents` folder is reported with `subagentsMissing: true`.

## 3. Report numbers
Story: numbers
Paths: plugin/lib/report.js, test/lib/report.test.js
Depends: transcripts
Acceptance: for six stories where five passed on the first attempt and one was escalated, `compute` gives 6/6 done, a first-attempt pass rate of 83% and an escalation rate of 17%

- [x] 3.1 Create `plugin/lib/report.js` with `cost(usage, models)` per design.md decision 7. Verify with `@report.numbers` tests in `test/lib/report.test.js`:
  - one million input tokens of `claude-haiku-5-5` cost the `input` price from `models.json`;
  - 5m writes, 1h writes and cache reads use their own prices;
  - a model ID not in `models.json` keeps its tokens and gets the cost `unknown` (spec scenario "Unknown model price");
  - the result names the `prices_date`.
- [x] 3.2 Add `compute(data)`, which is pure and turns stories, git facts, worktrees and the records from `findRuns` into story rows and run totals per design.md decision 6. Verify with `@report.numbers` tests on plain objects:
  - "Totals" from the spec (6/6, 83%, 17%);
  - "Escalated story" (attempt count 2, both models, escalated);
  - "Worker attempts found" (three workers linked to `add-upload.parser`);
  - "Gate blocks counted";
  - "Flaky reruns not recorded", and a recorded flaky step counted as 1;
  - two failed full runs in a row followed by a pass are one red-epic episode, and a later failure is a second one;
  - fix stories `demo.fix-1` in two sessions count as two;
  - wall-clock time per story and the summed session time;
  - "Old run": with no sessions, states still come from the stories and git, transcript numbers are `missing`, and `missing` lists the done stories without a worker.
- [x] 3.3 Add `collect(main, change, deps)`, which gathers the data for `compute`:
  - stories from `epic-start.readEpicStories`;
  - `Story:` trailers from `git log` on all refs except `bobbin-story/*` branches, compared exactly (design.md decision 6);
  - story worktrees under `.bobbin/worktrees/`;
  - runs from `transcripts.findRuns`;
  - `known: false` when there is no change folder in the main checkout or on the epic branch and no session.

  Verify with `@report.numbers` tests in a temp git repo with a two-story change, one `Story: demo.add` commit and a fake projects folder:
  - `demo.add` is done, `demo.mul` with a worktree folder is running, and a third story is to do;
  - a story with an integrated `Story:` commit only on its `bobbin-story/<id>` branch and a worktree is running, not done;
  - a `Story: demo.addx` commit does not make `demo.add` done;
  - an unknown change gives `known: false` and the list of change folders without `archive`;
  - no file in the repo changes (spec scenario "Report printed").

## 4. Markdown output
Story: markdown
Paths: plugin/lib/report-markdown.js, test/lib/report-markdown.test.js
Depends: numbers
Acceptance: `render` of a report with an escalated story, an unknown model and a missing session shows the story table, the totals, "Estimated cost (USD, prices of 2026-12-16)", `unknown` for that model's cost, and a "Missing data" section naming `cleanupPeriodDays`

- [x] 4.1 Create `plugin/lib/report-markdown.js` with `render(report, { date })`. It returns Markdown with:
  - a title with the change and the date;
  - a story table (state, attempts, models, escalated, failed verifications, flaky reruns, time);
  - a token table per model with the estimated cost;
  - the run totals;
  - a "Missing data" section when anything is missing (design.md decision 8).

  Verify with `@report.markdown` tests on plain report objects:
  - each column and each total from the run-report spec appears;
  - `not recorded`, `missing`, `unknown` and `n/a` are printed as words, never as 0;
  - the cost heading names the prices date;
  - the "Missing data" section names the sessions or stories and `cleanupPeriodDays`, and is absent when nothing is missing;
  - the output is the same for the same input.

## 5. Report script and command
Story: command
Paths: plugin/scripts/report.js, plugin/commands/report.md, test/packaging/report.test.js, test/packaging/inventory.test.js, README.md, docs/design.md
Depends: markdown, brief-id
Acceptance: `node plugin/scripts/report.js demo` in a temp repo with a fake projects folder prints the report, exits 0 and changes no file; `--save` writes `openspec/changes/demo/bobbin-report.md`

- [x] 5.1 Create `plugin/scripts/report.js <change> [--save]` per design.md decisions 1 and 9: main checkout from the current folder, Markdown on stdout, exit 0, 1 (unknown change with the list) or 2 (error). Verify with `test/packaging/report.test.js` (`@report.command ...`), which spawns the script with `CLAUDE_CONFIG_DIR` set to a temp folder holding synthetic transcripts:
  - "Report printed" (exit 0, and `git status --porcelain` is empty afterwards);
  - "Unknown change" (exit 1 and the known changes listed);
  - "Run from a worktree" (same output from `.bobbin/epics/demo`);
  - "Save" (the file holds the printed report and the date);
  - bad arguments exit 2.
- [x] 5.2 Replace `plugin/commands/report.md`. It runs `node "${CLAUDE_PLUGIN_ROOT}/scripts/report.js" $ARGUMENTS` from the repo root, shows the output unchanged, and on `--save` tells the human to commit the file with the change. Add `scripts/report.js` to the inventory in `test/packaging/inventory.test.js`. Verify with `@report.command` tests:
  - `report.md` keeps its `argument-hint`, names `scripts/report.js` and no longer says "placeholder";
  - `node --test test/packaging/inventory.test.js` passes, so the require check covers the script.
- [x] 5.3 Update `docs/design.md` §14 with the sources, the session and worker matching, the rule for each number, the cost formula and the missing-data rules from design.md. Update the README status line: `/bobbin:report` is implemented, `/bobbin:setup` is still a placeholder. Verify each rule in §14 matches a test name in 2.x to 5.1, and that `node --test` passes from the repo root.

## 6. Real-run check
Story: real-run
Paths: docs/design.md
Depends: command

- [x] 6.1 Do this check in the main session with the human, not in a worker: a worker may run only its step programs, `cd` and read-only git, so it cannot start `claude -p`. Make a stable copy of `plugin/` outside the repo. In a scratch git repo with a `bobbin.yaml` and a committed change `demo` with two small stories, run `claude -p "/bobbin:run demo" --plugin-dir <copy>` with the tools allowed as in design.md §18. Then run `node <copy>/scripts/report.js demo` in the scratch repo. Auto mode may refuse the nested run; if it does, ask the human to allow it, and never bypass permissions. Record in the "Observed" notes of `docs/design.md` §18, with the Claude Code version:
  - whether the report found the conductor session and both workers, linked by the `STORY:` line of the brief;
  - whether its token counts per model match the session's `cost-state` `modelUsage` tokens (cost may differ, because prices come from `models.json`);
  - how the `/bobbin:run` prompt was recorded (the open question in design.md);
  - whether flaky reruns showed as "not recorded".

  Verify the notes name the version and each of the four points.

## 7. Result block in the hand-back call
Story: handback
Paths: plugin/lib/transcripts.js, test/lib/transcripts.test.js
Acceptance: a worker transcript whose last assistant message is only a `SubagentHandback` tool use with the result block in its input gives the story from that block and `result: done`

- [x] 7.1 Added during the run (user decision, 2026-12-19): in Claude Code 2.1.329 a worker ends with a `SubagentHandback` tool call, not a text message, and its result block is inside the tool input. `/bobbin:report report` showed 0 attempts for `report.brief-id` and `report.transcripts`, whose briefs still had `STORY: <story-id>`, and `result` was `none` for every worker. Make `findRuns` read the final message's text from its text blocks and from the string values of a `SubagentHandback` tool input, for both the `STORY:` fallback and `RESULT:`. The `<change>.` prefix rule stays. Verify with `@report.handback` tests in `test/lib/transcripts.test.js`:
  - a worker whose brief has no `STORY:` line and whose last message is only a `SubagentHandback` call with `STORY: demo.mul` and `RESULT: done` gives story `demo.mul` and result `done`;
  - a `SubagentHandback` with `RESULT: failed` gives `failed`;
  - a final text message still works as before.

  Every existing `@report.transcripts` test must still pass.

## 8. Accurate times
Story: time
Paths: plugin/lib/transcripts.js, plugin/lib/report.js, plugin/lib/report-markdown.js, test/lib/transcripts.test.js, test/lib/report.test.js, test/lib/report-markdown.test.js, docs/design.md
Acceptance: for a synthetic session with planning before `/bobbin:run demo`, a question answered after 2 minutes, an idle gap of 4 minutes, a worker whose file starts with copied answers, and other work after the last `epic.js` call, the report gives the worker time from its brief, the run interval from the prompt to the last run activity, the waits, and the same times on a second run

- [ ] 8.1 Added during the run (user decision, 2026-12-19): the metrics are used to improve Bobbin, so they must be accurate. `report.handback` showed 3m 18s for 21 seconds of work, and the run total counted planning, the human's waits and work after the run. In `plugin/lib/transcripts.js`, apply the rules of design.md decision 10: worker `start` from the brief; per session the run interval (`runStart`, `runEnd`), the busy intervals and the waits for the human. Verify with `@report.time` tests in `test/lib/transcripts.test.js` on synthetic JSONL:
  - a worker file with two `queued_command` attachments minutes before the brief starts at the brief;
  - `/openspec-propose` 9 minutes before `/bobbin:run demo` gives `runStart` at the second prompt;
  - prompts, `report.js` and `node -e` calls after the last `epic.js` or `tier.js` call do not move `runEnd`;
  - an `AskUserQuestion` answered after 2 minutes gives a 2-minute wait, and 0 when a worker ran the whole time;
  - an `end_turn` followed 4 minutes later by a prompt with `origin.kind` `human` gives a 4-minute wait, and less when a background tier task was pending part of that time.
- [ ] 8.2 In `plugin/lib/report.js` and `plugin/lib/report-markdown.js`, compute and show wall-clock time, waiting for the human and active time in the run totals, and story time minus waits (design.md decision 6). Verify with `@report.time` tests in `test/lib/report.test.js` and `test/lib/report-markdown.test.js`:
  - the delta scenarios "Lines before the instructions", "Work before and after the run", "Waiting for an answer", "Worker runs during a question" and "Idle until the next prompt";
  - the totals table names "Wall-clock time", "Waiting for the human" and "Active time";
  - with no sessions all three are `missing`.

  Update the time rules in `docs/design.md` §14 to match decision 10. Every existing `@report.*` test must still pass (`node --test test/lib/*.test.js test/packaging/*.test.js`).
