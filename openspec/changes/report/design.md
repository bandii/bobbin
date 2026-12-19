# Design

## Context

Motivation and scope: see proposal.md. Requirements: the `run-report` main spec plus this change's delta.

What exists today:
- `plugin/lib/epic-start.js` has `readEpicStories(main, change)` (stories from the epic worktree, else the epic branch, else the main checkout's `HEAD`), `findStory`, `storyModels(config, paths)`, `storyWorktree(main, id)` and `epicPath(main, change)`.
- `plugin/lib/git.js` has `git(args, cwd)` and `mainCheckout(cwd)`, which works from any worktree.
- `plugin/lib/models.js` reads `models.json`: aliases from weakest to strongest, each with its full model ID (`model`), its `prices` and the file's `prices_date`.
- `plugin/lib/epic-prepare.js` builds the worker brief. Its result reminder ends with the literal text `STORY: <story-id>`. The real ID appears only as `# Story <id>` and ``Story ID: `<id>` ``.
- `epic.js merge` makes one epic commit per story with a `Story: <id>` trailer and ticks the story's boxes in the same commit.

Observed in the transcripts of the headless tests (Claude Code 2.1.329, 2026-12-18 and 2026-12-19):
- A session is `~/.claude/projects/<slug>/<session-id>.jsonl`. The slug is the session's folder with every character that is not a letter or digit replaced by `-`. For example, `D:\repo\bobbin` becomes `D--repo-bobbin`.
- Each line is one JSON object with a `type`. Lines of type `assistant` carry `timestamp` and `message` with `id`, `model` (a full ID such as `claude-haiku-5-5`) and `usage`.
- **One response is split over several lines with the same `message.id`.** In one session, 15 assistant lines had 10 IDs; in one worker, 11 lines had 4 IDs. Each line repeats the usage.
- `usage` holds `input_tokens`, `output_tokens`, `cache_read_input_tokens` and `cache_creation.ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens`.
- A typed or headless prompt appears as a `queue-operation` line with `content: "/bobbin:run demo"`. The command then calls the `Skill` tool with `skill: "bobbin:conductor"` and `args: "demo"`.
- Subagents are `<session-id>/subagents/agent-<agent-id>.jsonl`, each with `agent-<agent-id>.meta.json`: `agentType` (`bobbin:bobbin-worker`), `model` (the alias given to the Agent tool), `toolUseId` and `finished`. The first line of the transcript is the brief as a `user` message.
- A verify-gate block is a `user` line in the worker transcript whose text starts with `Stop hook feedback:` and contains `verify-gate (failed check`.
- A finished background Bash task appears as a `user` line with `<task-notification>`, its `<tool-use-id>`, `<status>` (`completed` or `failed`) and `<summary>` with the exit code. The command's output is in a temporary file, not in the transcript. It reaches the transcript only when the conductor reads that file.
- A `cost-state` line holds Claude Code's own cost total. The report does not use it, because the spec requires prices from `models.json`.

Observed in the interactive run of this change (2026-12-19), which the first report timed wrong:
- **A worker transcript can start before the brief.** The answers the human gave to AskUserQuestion were copied into the next worker's file as `attachment` lines of type `queued_command`, with their own earlier timestamps. Here they were 3 minutes and 21 seconds before the brief. `report.handback` showed 3m 18s for a worker that worked 21 seconds.
- **A session holds more than the run.** This session began with `/openspec-propose` 9 minutes before `/bobbin:run report`, and went on with other work after the run finished.
- **Prompts typed by the human** are `user` lines with `origin.kind` `human`. Task notifications have `origin.kind` `task-notification`, and agent hand-backs `peer`.
- **Waits for the human:** two AskUserQuestion calls waited 37 seconds and 2m 21s for the answer. After the run finished, the session ended its turn (`stop_reason` `end_turn`) and waited 3m 40s for the next prompt.

## Goals / Non-Goals

**Goals:**
- One read-only script that prints the whole report, with tested modules behind it.
- Every number has one clear rule. When a source is missing, the report says so instead of showing zero.
- Tests use small synthetic transcripts. Real transcripts contain account IDs, so the tests never copy them.

**Non-Goals:**
- No new record of a run. The conductor does not change, and nothing new is written during a run.
- No exact cost. The cost is an estimate from the price table.
- No search of other repositories, other machines or archived change folders.

## Decisions

### 1. A script, not a skill

`plugin/scripts/report.js <change> [--save]` does all the work and prints Markdown on stdout. `commands/report.md` runs it from the repo root with `node "${CLAUDE_PLUGIN_ROOT}/scripts/report.js" $ARGUMENTS` and shows the output unchanged.

- Exit 0: report printed (and saved with `--save`).
- Exit 1: unknown change. The output says so and lists the change folders under `openspec/changes/` (without `archive`).
- Exit 2: an error, such as bad arguments or no git repository.

Why: counting tokens over thousands of JSONL lines in the model's context is slow, costly and not repeatable. A script gives the same numbers every time and can be tested. Alternative considered: a skill that reads the transcripts itself. Rejected for those reasons.

### 2. Modules

| Module | Job | I/O |
|---|---|---|
| `plugin/lib/transcripts.js` | Find and read transcripts. Turn each conductor session and each worker into a plain record. | File reads only, through `deps` |
| `plugin/lib/report.js` | `collect(main, change)` joins the records with `tasks.md`, git and worktrees. `compute(data)` returns story rows and totals. `cost(usage, models)` prices token counts. | `collect` through `deps`; `compute` and `cost` are pure |
| `plugin/lib/report-markdown.js` | `render(report, { date })` returns the Markdown text. | None |
| `plugin/scripts/report.js` | Arguments, main checkout, `--save`, exit codes. | Writes only with `--save` |

`compute` and `render` get plain objects, so most tests need no files at all.

### 3. Finding the transcripts

1. Take the main checkout with `git.mainCheckout(process.cwd())`. A run from a worktree then reads the same data (delta scenario "Run from a worktree").
2. The projects folder is `$CLAUDE_CONFIG_DIR/projects` when that variable is set, else `~/.claude/projects`.
3. The project folder is the slug of the main checkout. On Windows the match is case-insensitive, because the drive letter case can differ.
4. A session belongs to the run of the change when it has either:
   - a `queue-operation` or `user` line whose text starts with `/bobbin:run <change>` followed by a space or the end;
   - a `user` line with `<command-name>/bobbin:run</command-name>` and `<command-args>` whose first word is the change; or
   - a `Skill` tool use with `skill` `bobbin:conductor` (or `conductor`) and `args` whose first word is the change.

   Both forms are checked, because a typed command and a headless prompt can be recorded differently.
5. The workers of a session are the files in `<session-id>/subagents/` whose `.meta.json` has `agentType` `bobbin:bobbin-worker`. Other subagents are ignored (delta scenario "Other sessions ignored").

Alternative considered: scan every project folder and match on the `cwd` field. Rejected as slow. It stays the fallback idea in Risks for very long paths.

### 4. Reading one transcript

`readTranscript(file)` reads the file line by line and skips lines that are not valid JSON. A session can still be open and end in a half-written line. It returns:
- `start` and `end`: the first and last `timestamp`. For a worker, `start` is the timestamp of its first `user` line (the brief), so lines copied in before it do not count (decision 10);
- `usage`: tokens per full model ID, summed once per `message.id`, taking the last line of each ID (delta scenario "Message counted once"). Lines with model `<synthetic>` and lines without `usage` are skipped;
- for workers:
  - `story`: from the first `STORY: <id>` line in the brief (the first `user` message), else from the last one in the final assistant message;
  - `result`: the `RESULT:` value of the final message, or `none`;
  - `gateBlocks`: the number of verify-gate blocks;
  - `model`: the alias from `.meta.json`, else the alias whose `model` field matches the transcript's model ID.
- for conductor sessions:
  - `questions`: the number of `AskUserQuestion` tool uses;
  - `fixPrepares`: the IDs in Bash commands that contain `epic.js` and `prepare <change>.fix-<n>`;
  - `tierRuns`: one per Bash command that contains `tier.js` and `full` or `component`. Each holds the form, the story (for `component`), and the exit code from the matching `<task-notification>` (`<tool-use-id>` equals the tool use ID). A foreground call has no notification; its exit code comes from its tool result;
  - `tierResults`: every tier JSON object found in any tool result text, as a line that parses to an object with `tier` and `steps`. Its `flaky` list and `story` are kept.

### 5. The story line in the brief

`epic-prepare.js` changes `RESULT_REMINDER` into a function of the ID, so the brief ends with `STORY: add-upload.parser`. The reader takes the first line of the brief that is exactly `STORY: <value>` (upper case) and whose value starts with `<change>.`. That prefix rule matters:
- the brief copies the story section of `tasks.md`, which has the line `Story: parser` with only the key;
- a retry brief adds failure notes, which can contain the gate's format text `STORY: <story-id>`.

Neither line starts with `<change>.`, so neither is taken. The worker still writes its own result block. When the two differ, the brief wins, because the conductor wrote it.

Why: the spec already links workers by the `STORY:` line, and a worker that runs out of turns or crashes has no result block. Alternative considered: also parse ``Story ID: `<id>` ``. Rejected: one rule is simpler. Older transcripts link only through their result block.

### 6. Rules for each number

Story rows (regular stories from `tasks.md`; fix stories get their own rows below them):

| Number | Rule |
|---|---|
| State | `done` when every box of the story is ticked in the stories from `readEpicStories`, or a commit carries its `Story:` trailer on any ref except story branches. The commits come from `git log --exclude=refs/heads/bobbin-story/* --all --format=%(trailers:key=Story,valueonly)`, compared exactly in JS. Story branches are left out because `epic.js integrate` makes the `Story:` commit there before tier 2 and `merge`, so an integrated story is still running. Else `running` when `.bobbin/worktrees/<id>` exists. Else `to do`. |
| Attempts | Number of worker transcripts linked to the story. |
| Models | Aliases of those attempts, in time order. |
| Escalated | Yes when a later attempt used a model ranked above the first attempt's model (`models.rank`). |
| Failed verifications | Sum of `gateBlocks` over the attempts. |
| Flaky reruns | Sum of `flaky` entries in `tierResults` with this story. "not recorded" when the story had a `tier.js component` run but no tier result for it is in a transcript, or it had no tier run at all. |
| Tokens | Input, output, cache write and cache read per model, summed over the attempts. |
| Time | From the brief of the first attempt to the end of the last attempt, minus waiting for the human in that span (decision 10). |

Run totals:

| Number | Rule |
|---|---|
| Done | Done stories out of all regular stories. |
| First-attempt pass rate | Done stories with exactly one attempt, divided by stories with at least one attempt. With no attempts it is "n/a". |
| Escalation rate | Escalated stories divided by stories with at least one attempt. |
| Fix stories | Distinct fix IDs prepared, counted per session, because the fix counter starts at 1 in each session. Commits with a `Story: <change>.fix-<n>` trailer are the floor when transcripts are gone. |
| Red-epic episodes | A `tier.js full` run with exit code 1 that follows the session start or a passing full run. Consecutive failures belong to one episode. |
| Questions | Sum of `questions` over the conductor sessions. |
| Tokens and cost | Per model over conductor sessions and all workers, with a conductor row and a workers row. |
| Sessions | Number of conductor sessions found. |
| Wall-clock time | Sum over the sessions of the run interval (decision 10). Workers run inside a session, so they are not added again. |
| Waiting for the human | Sum over the sessions of the waits in decision 10. |
| Active time | Wall-clock time minus waiting for the human. |

Example: six stories, five done with one attempt, one done with a haiku attempt and a sonnet attempt. Done is 6/6, the first-attempt pass rate is 5/6 = 83% and the escalation rate is 1/6 = 17%.

### 7. Cost

`cost(usage, models)` looks up each full model ID in the `model` fields of `models.json`. A known model costs `input × input + output × output + 5m writes × cache_write_5m + 1h writes × cache_write_1h + reads × cache_read`, divided by one million. An unknown ID keeps its tokens and gets the cost `unknown`, and the total says it leaves those tokens out. The report heading says "Estimated cost (USD, prices of <prices_date>)".

Alternative considered: use Claude Code's `cost-state` total. Rejected: the spec names `models.json`, and `cost-state` covers the whole session, not the change.

### 8. Missing data

The report has a "Missing data" section when any of these is true:
- no conductor session was found;
- a done story has no worker transcript;
- a session's `subagents` folder is missing.

The section lists the sessions or stories and says that Claude Code deletes transcripts after `cleanupPeriodDays` (30 days by default). Numbers that need transcripts show `missing` in those rows. State, done count and fix-story floor still come from `tasks.md` and git (spec scenario "Old run").

### 9. Unknown change and saving

A change is known when `openspec/changes/<change>/` exists in the main checkout or on the epic branch, or a conductor session matches it. Otherwise the script exits 1 with the known change folders.

`--save` writes the printed text plus a first line `Saved on <YYYY-MM-DD>` to `openspec/changes/<change>/bobbin-report.md` in the main checkout, and replaces an existing file. It fails with exit 2 when that folder does not exist. The script does not commit; the human commits the file with the change.

### 10. Time

Times are used to improve Bobbin, so they count only the run and leave out the human. The reader works them out per conductor session from timestamps alone. The example values are from the run of this change.

- **Worker attempt.** From the worker's first `user` line (the brief) to its last line. `attachment` lines before the brief are ignored. Attempts are ordered by this start.
- **Run interval.** One per session:
  - It starts at the first line that matched the change in decision 3: the `/bobbin:run <change>` prompt or the conductor `Skill` call. Here: 17:00:29, not the session start at 16:51:23.
  - It ends at the latest run activity: the result or `<task-notification>` of the last Bash call that runs `epic.js` or `tier.js` with the change, or the end of the last worker of the change. Other calls, such as `report.js` or `node -e`, do not extend it. So the times stay the same each time the report runs.
- **Busy intervals.** Each worker attempt, and each background Bash call of the run, from its `tool_use` to its `<task-notification>`.
- **Waiting for the human.** Inside the run interval, the union of:
  - each `AskUserQuestion` call, from its `tool_use` to its `tool_result` (matched by ID);
  - each gap from an assistant line with `stop_reason` `end_turn` to the next `user` line with `origin.kind` `human`.

  The busy intervals are subtracted from these waits. The conductor keeps workers running while a question is open, and that is run time, not waiting.
- **Active time.** The run interval minus waiting for the human.

Expected for this change's session: about 36 minutes wall-clock (17:00:29 to the last full run at about 17:36:46), about 6m 38s waiting (37s, 2m 21s and 3m 40s), about 30 minutes active, and 21 seconds for `report.handback`.

Alternative considered: Claude Code's `totalDuration` in `cost-state`. Rejected: it covers the whole session and does not separate the waits.

## Risks / Trade-offs

- [Claude Code changes its transcript format] → The reader takes only a few fields and skips what it does not know. A missing field gives `missing`, not a crash. `docs/design.md` §18 records the version the format was checked with.
- [Very long folder paths get a shortened slug] → The slug rule is tested for normal paths only. When the folder is not found, the report says where it looked. Scanning all project folders by `cwd` is a later fix if this happens.
- [Flaky reruns are often "not recorded"] → The conductor reads tier output only when it needs it. This is accepted rather than adding a log (delta scenario "Flaky reruns not recorded").
- [Big transcripts] → Files are read line by line and only kept as small records. A run with dozens of workers reads in seconds.
- [The run end depends on how the conductor calls its scripts] → It matches `epic.js` and `tier.js` with the change in a Bash command, as the conductor skill does. A conductor that ran them another way would end the interval early. The tests pin the forms the skill uses.
- [Command text matching is loose] → Bash commands are matched on `epic.js`, `tier.js` and the change name. A conductor of another change in the same session is told apart by the change name in the command.
- [Earlier runs have briefs without the `STORY:` line] → Those workers link through their result block. A worker of such a run that has no result block counts as unlinked and is listed under missing data.

## Migration Plan

None. The report is new and read-only. The brief change affects only workers started after it.

## Open Questions

- Whether a typed `/bobbin:run` in an interactive session is recorded as a `queue-operation` or only as a `user` line with `<command-name>`. Both are matched; task 6.1 confirms which one appears.
