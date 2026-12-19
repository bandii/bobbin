# Design

## Context

Motivation and scope: see proposal.md. Requirements: the `epic-execution`, `epic-lock` and `failure-dialogue` main specs plus this change's deltas.

What exists today:
- `plugin/lib/stories.js` `parseStories(change, markdown)` returns each group with `id`, `key`, `heading`, `paths`, `depends` and `tasks`, and every task carries its `line` and `done`. `validate-stories.js` adds `validateStories(parsed, { components })`, `checkChange(repoRoot, change)` and `insideComponents(path, components)`. That last one builds the sample path a glob stands for and matches it against component globs.
- `plugin/lib/git.js` has `git(args, cwd)` (argument arrays, errors carry stderr), `mainCheckout`, `changedFiles` (uncommitted plus untracked), `diffFiles(worktree, base)`, `branchExists` and `isMerged`.
- `plugin/lib/gate.js`:
  - `loadGateConfig(main)` validates the main checkout's `bobbin.yaml` without the ownership check.
  - `readCounter` and `counterFile` handle `.bobbin/gate/<agent_id>.json`, which holds `{ failures, exhausted, story, last }`.
  - The zero-test check is inline in `decide`, and `FIX_STORY` is `/\.fix-\d+$/`.
- `plugin/lib/models.js` has `stronger(a, b)` and `rank(alias)` from `models.json` (`haiku < sonnet < opus < fable`). These are the same aliases the Agent tool's `model` parameter takes.
- `plugin/lib/glob.js` has `matchGlob` and `samplePath`. `bobbin-dir.js` `ensureBobbinDir` creates `.bobbin/` and its `.gitignore`.
- `tier.js` runs tiers 2 and 3. `stories.js check` validates the main checkout. Both are called by absolute path through `${CLAUDE_PLUGIN_ROOT}`, which is expanded in skills and commands (design.md §18).
- Observed in headless tests: a `claude -p` session waits for a background Bash task and reads its result.

## Goals / Non-Goals

**Goals:**
- Every git and `tasks.md` operation of a run is one tested script call with a JSON result. The skill never writes git commands itself. An LLM improvising `git rebase` or editing checkboxes by hand is the main way a run could corrupt the epic branch.
- The skill holds only what needs judgment or a Claude Code tool:
  - starting subagents;
  - waiting for background tasks;
  - reading result blocks;
  - counting attempts;
  - the lock;
  - talking to the human.
- Session state stays in the conversation, as the specs say: attempt counts, held stories, the lock, the fix counter and the worker limit. The script receives it as arguments when it needs it.

**Non-Goals:**
- `/bobbin:go` and `/bobbin:report`.
- Any change to tiers 1 to 3, the hooks or `stories.js`.
- Detecting usage limits from exit codes. There are none, so the skill reads the error text.
- Recovering automatically from a conflict on shared files that path overlap does not catch. That is retried from the new tip, as specified.

## Decisions

**Module split.**
- The operations live in three library modules, with all I/O through injectable `deps`, following the pattern of `gate.decide` and `tiers.runTier2`. Three files instead of one let the stories that build them run as separate workers, and each fits one fresh context:
  - `plugin/lib/epic-start.js`: the shared helpers (epic and story paths and branches, reading the epic's `tasks.md`, finding a story or fix story, `storyModels`), plus `start` and `ready`;
  - `plugin/lib/epic-prepare.js`: `prepare`, `discard`, the worker brief and the gate-file cleanup;
  - `plugin/lib/epic-merge.js`: `integrate`, `merge` and `commit-plan`.
- `plugin/scripts/epic.js` is a thin script: it parses arguments, calls one operation, prints one JSON line and sets the exit code. Exit 0 means ok, 1 a reported problem (invalid stories, conflict, path violation, ...), and 2 an error with nothing changed (bad arguments, unknown story, no repository).
- Alternative: put the logic only in SKILL.md and let the session run git. Rejected: it cannot be tested, and it differs from run to run.
- Alternative: one long-running script that drives the run. Rejected: plugin-packaging rules out a runner, and the session must stay the conductor so it can ask.

**Git operations.** The new git steps (worktree add and remove, commit, rebase, `merge --ff-only`, `branch -D`) go through `git.git([...])` from the epic modules. `plugin/lib/git.js` is not changed. Helpers that more than one module uses live in `epic-start.js`.

**Where things are read.**
- Configuration always comes from the main checkout:
  - `start` uses the full check with ownership (`validate-config.checkConfig`), as the start of a run requires.
  - The other subcommands use `gate.loadGateConfig`.
- Stories come from `tasks.md` in the epic worktree `.bobbin/epics/<change>` once the epic branch exists. Before that, they come from the main checkout's committed `tasks.md`. `start` refuses to create anything while `openspec/changes/<change>/` has uncommitted files, so the two are the same at creation.
- Fix stories (`FIX_STORY`) are not in `tasks.md`. Every subcommand that takes a story ID accepts `<change>.fix-<n>` and treats it as a fix story.

**Subcommands.** Each takes IDs only.
- `start <change> [--hint sequential|<n>]`:
  - Validates the config and stories. Invalid stories exit 1 with the errors, and the skill offers the planning skill.
  - Checks that the change folder is committed.
  - Creates `bobbin/<change>` from the main checkout's `HEAD` when it is missing.
  - Adds the epic worktree when it is missing. This also covers a deleted `.bobbin/`.
  - Computes the effective limit as `min(hint, max_workers)`, with a `note` when the hint was lowered.
  - Lists each story with `state` (`done` / `running` / `todo`), `models: { worker, escalator }` and, when a worktree is left over, `leftover: { changed, commitsAhead, exhausted }`. Leftover fix worktrees are listed separately.
  - Reports `resumed: true` when the epic branch already existed.
- `ready <change> --running <ids> --held <ids> --limit <n>`:
  - A story with a worktree is never dispatched: it is running, waiting in the queue or in tier 2. Its paths still count for overlap. `--running` (stories with a live worker) counts only toward the limit.
  - Returns `dispatch` (IDs to start now, at most `limit - running`) and `waiting` (each with a reason: `depends`, `overlap`, `blocked-by-held`, `limit`).
  - `held` covers stories the session failed, skipped or is asking about. Their dependents report `blocked-by-held`.
  - When no story can ever start, `done: true` or `stuck: true` tells the skill to finish or ask.
- `prepare <story-id> --change <change>`:
  - Refuses with exit 1 when the story's worktree already exists, so a skill mistake cannot delete finished work. A retry calls `discard` first.
  - Deletes a leftover story branch without a worktree.
  - Removes gate count files whose `story` is this ID.
  - Creates `.bobbin/worktrees/<id>` on `bobbin-story/<id>` from the epic tip.
  - Returns `worktree` (absolute), `base` (the epic tip), `paths`, `model` (the worker and escalator, or the fixer for a fix story) and `brief`.
- `integrate <story-id> --change <change>`. The stages, in order, each ending the call with `ok: false, stage: <name>` when it fails:
  - `budget`: a count file names the story and is exhausted.
  - `empty`: there is nothing to commit and no commit ahead of the epic.
  - `commit`: the worker's changes are committed with message `<change>: <story title>` and trailer `Story: <id>`. If the work is already committed, as after a resume, this is skipped. A failing commit hook ends here with its output.
  - `conflict`: the rebase on `bobbin/<change>` conflicted. The rebase is aborted, and the conflicting files are listed.
  - `paths`: some files of `diffFiles(worktree, epic)` lie outside the allowed paths. They are listed.
  - `untagged`: the tagged-test check failed. Fix stories skip it.

  On success the story worktree is clean, rebased, and one commit ahead of the epic. That is exactly what `tier.js component` requires.
- `merge <story-id> --change <change>`:
  - Requires the story to be exactly one commit ahead of the current epic tip.
  - Ticks the story's checkboxes in its worktree's `tasks.md`, using the line numbers from `parseStories` and changing only `[ ]` to `[x]`. Fix stories tick nothing.
  - Amends the commit.
  - Fast-forwards the epic worktree with `git merge --ff-only bobbin-story/<id>`.
  - Removes the worktree and the branch, and clears the story's count files.
  - Returns the new epic tip and `ticked`.
- `discard <story-id> --change <change>` runs `git worktree remove --force`, `git branch -D` and clears the count files. It succeeds when there is nothing to remove.

**Worker brief.** `prepare` builds it in code so every worker gets the same instructions. It is markdown with these parts:
- the story ID and the absolute worktree path;
- the story's section of `tasks.md`, verbatim;
- the allowed paths, or for a fix story the fix scope;
- the top-level and component notes. Text is copied; a `{ file }` pointer becomes "read `<path>` in the worktree";
- `test_tagging`, with `{id}` and `{id_safe}` replaced, plus "your story ID is `<id>`";
- the story steps as command lines with the ID filled in (for a fix story, the component steps);
- the MCP line: the `mcp` entries, or "you may use no MCP tools";
- the reminder of the result block.

The skill appends the failure notes of earlier attempts and, for a fix story, the failing full-run output.

**Models.**
- `storyModels(config, paths)` finds the components each story path falls in, using the same sample-path rule as `insideComponents`.
- It takes the strongest `worker` and the strongest `escalator` with `models.stronger`.
- A fix story uses `config.models.fixer` for every attempt (epic-lock delta).
- The skill passes the alias as the Agent tool's `model` and says which one it chose.

**Path overlap.** A new `glob.overlaps(a, b)` returns true when `matchGlob(a, samplePath(b))` or `matchGlob(b, samplePath(a))` holds. Two stories overlap when any pair of their paths does. It is cheap and catches the common cases: nesting, equal paths, and a file under a folder glob. A pair it misses only costs a rebase conflict (epic-execution delta).

**Shared tagged-test check.**
- The inline check in `gate.decide` moves to `gate.hasTaggedTest({ files, globs, id, readFile })`.
- The gate calls it with its uncommitted file list, and `integrate` with the committed diff against the epic.
- The globs are those of the components owning a changed file. An empty glob list passes, so `tests: none` stories need no tag.
- The existing `@hooks` gate tests are the regression check.

**Gate counter matching.**
- The Agent tool does not reliably expose the worker's `agent_id` to the skill, but the gate already writes the `story` field. So the script matches count files by `story`.
- `prepare` deletes them before an attempt, which makes a stale exhausted file harmless.
- `integrate` reads them after the attempt.
- A worker whose final message had no `STORY:` line leaves a file with `story: null`. The conductor reads such a worker's own result as invalid and counts the attempt failed anyway.

**The conductor skill.** `SKILL.md` is the loop, in plain numbered steps:
1. **Start.**
   - Parse `<change> [sequential|<n>]` and run `start`.
   - Exit 1 with story errors: offer the planning skill, then stop and ask for a commit.
   - Uncommitted files: name them and ask for a commit.
   - Exit 2: report it and stop.
2. **Resume.**
   - When `resumed` is true, report each leftover. A worktree with no changes and no commits is discarded. A story worktree with work is shown, and the human chooses to integrate it or discard it. Leftover fix worktrees are discarded (epic-lock delta).
   - Then run tier 3 before anything merges.
3. **Dispatch.**
   - Call `ready`, then for each ID call `prepare` and start an `Agent` with `subagent_type: "bobbin:bobbin-worker"`, the `model`, `run_in_background: true`, and the brief plus notes.
   - Say which model was chosen.
   - Do not dispatch while tier 3 runs or while the epic is locked (only fix stories run then).
4. **Worker returns.**
   - Parse the `STORY:` / `RESULT:` / `REASON:` block. A missing or invalid block is a failed attempt.
   - `done`: run `integrate`. On ok, run `tier.js component` in background Bash and wait. On a pass, run `merge`, then `tier.js full` in the background; the epic is busy until it reports.
   - `blocked`, the `paths` stage and other ask-points: hold the story and ask.
   - `failed`, `budget`, `conflict`, `untagged`, a tier 2 failure or an invalid block: a failed attempt. Call `discard`, record the notes, and retry or escalate per `retries`. When the attempts are used up, hold the story and ask the failed-story question.
5. **Queue.** Finished stories wait in session order. Only one is integrated at a time, and none while tier 3 runs or the epic is locked, except fix stories.
6. **Lock.**
   - A tier 3 failure locks the epic and starts fix story `<change>.fix-<n>` with the fixer model and the failing output. The skill calls `prepare` for it directly, not `ready`: a fix story ignores path overlap and the worker limit, and only one runs at a time (epic-lock delta).
   - When a fix merges, tier 3 runs again. Green unlocks the epic. Red starts the next fix attempt with the new output.
   - When the fix attempts are used up, keep the epic locked and ask.
7. **Questions** follow failure-dialogue: what happened, story, stage, attempts, and options with their effect. They are asked with AskUserQuestion. Other stories keep running while a question is open.
   - Edit, split, or fix the spec and re-plan: edit the change folder in the epic worktree, show the read-only `git diff`, and after approval call `epic.js commit-plan <change>`, which validates and commits it (below). The skill itself runs no git write command.
8. **Usage limit.** An error naming a usage limit drops the limit to 1 for the session, and the skill says so. If no work can continue, stop and say that `/bobbin:run <change>` resumes.
9. **Finish.** When every story is done and the last tier 3 passed, report the branch and the story count, suggest a PR into the main branch, and suggest `/bobbin:report <change>`.

**`commit-plan`.** For the edit and split options, `epic.js commit-plan <change>`:
- validates the epic worktree's `tasks.md`;
- refuses when any dirty file in the epic worktree lies outside `openspec/changes/<change>/`;
- commits the change folder with message `<change>: edit plan`.

It serves edit, split, and "fix the spec and re-plan". For a re-plan, the conductor edits the proposal, spec deltas, design or `tasks.md` in the epic worktree with the human, and can use the planning skill's rules for the story lines. Edits made in the main checkout do not reach the run, because the run reads the epic branch.

The skill shows `git diff` (read-only) before it asks.

**Headless.**
- The skill never checks a flag. In `claude -p` the AskUserQuestion tool is not available, or it returns without an answer. At the first question the skill writes the summary instead (story, stage, reason, and how to resume), leaves the branch and worktrees as they are, and ends.
- The headless story checks this behavior and records the result.

**`/bobbin:run`.** The command file passes `$ARGUMENTS` to the conductor skill and holds no logic of its own.

## Risks / Trade-offs

- [The conductor's context grows with many stories and long tier outputs] → The scripts return short JSON. Tails appear only in failures. The brief is built by the script, not pasted from files. A large change is still an open item in design.md §18.
- [A commit hook in the user's repo fails or rewrites files during `integrate`] → The `commit` stage reports the hook output and the conductor asks. Bobbin does not skip hooks.
- [Path overlap by sample path misses exotic glob pairs] → A rebase conflict and a retry, as specified.
- [The skill misreads a result or skips a step] → Every state-changing step is a script call with a precondition check: `merge` refuses unless the story is exactly one commit ahead of the epic, and `tier.js` refuses a story that is not rebased. A skipped step fails loudly instead of corrupting the epic.
- [The headless detection depends on how `claude -p` treats AskUserQuestion] → The headless story records it. If the tool hangs instead, `run.md` gains a `--headless` hint, which is a small change to the skill only.
- [Ticking amends the commit after tier 2 ran] → The amend adds only `tasks.md` lines from `[ ]` to `[x]`, which no test reads. `merge` checks that the story's diff is otherwise unchanged.

## Migration Plan

Additive. The placeholders of `run.md` and the conductor skill are replaced. The gate refactor keeps its behavior, which the existing tests check. Rollback is reverting the commits. Because this change builds `/bobbin:run`, it is applied with `/openspec-apply-change`.

## Open Questions

- How `claude -p` presents AskUserQuestion. Answered by the headless story; only the skill's wording depends on it.
