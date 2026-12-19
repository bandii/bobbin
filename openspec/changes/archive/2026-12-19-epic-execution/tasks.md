# Tasks

## 1. Path overlap
Story: overlap
Paths: plugin/lib/glob.js, test/lib/glob.test.js
Acceptance: `src/Upload/**` overlaps `src/Upload/Parser.cs` and does not overlap `src/Api/**`

- [x] 1.1 Add `overlaps(a, b)` to `plugin/lib/glob.js`: true when `matchGlob(a, samplePath(b))` or `matchGlob(b, samplePath(a))`. Verify with tests in `test/lib/glob.test.js` named `@epic-execution.overlap ...` for:
  - the delta scenarios "Nested globs overlap" and "Separate folders";
  - equal literal paths;
  - `*` against `docs/**` (no overlap);
  - `plugin/**` against `plugin/lib/*.js` (overlap).

  The existing glob tests must still pass.

## 2. Shared tagged-test check
Story: tagged-test
Paths: plugin/lib/gate.js, test/lib/gate.test.js
Acceptance: the gate behaves as before, and `hasTaggedTest` passes for an empty glob list and fails when no changed test file contains the ID or its `{id_safe}` form

- [x] 2.1 Move the zero-test check out of `gate.decide` into an exported `hasTaggedTest({ files, globs, id, readFile })` per design.md, and call it from `decide`. Verify with `@epic-execution.tagged-test` tests in `test/lib/gate.test.js`:
  - an empty glob list passes;
  - a matching test file containing the ID passes;
  - a file containing only the `{id_safe}` form passes;
  - a changed non-test file containing the ID fails;
  - a deleted test file (`readFile` returns `''`) fails.

  Every existing `@hooks` gate test must still pass (`node --test test/lib/gate.test.js test/packaging/verify-gate.test.js`).

## 3. Run start and ready stories
Story: start
Paths: plugin/lib/epic-start.js, test/lib/epic-start.test.js
Depends: overlap
Acceptance: `start` on a committed valid change creates `bobbin/<change>` and `.bobbin/epics/<change>` and lists every story with its state and models; `ready` never returns two overlapping stories or a story whose dependency is not done

- [x] 3.1 Create `plugin/lib/epic-start.js` with the shared helpers from design.md:
  - epic and story paths and branch names under the main checkout;
  - `readEpicStories(main, change)`, which parses `tasks.md` from the epic worktree, or from the main checkout's `HEAD` when there is no epic branch;
  - `findStory(stories, id, change)`, which also accepts `<change>.fix-<n>`;
  - `storyModels(config, paths)`.

  Verify with `@epic-execution.start` tests in `test/lib/epic-start.test.js`:
  - the delta-spec model scenarios "Story in one component" and "Story across components" (`haiku` and `sonnet` give `sonnet`);
  - a fix ID resolving to a fix story;
  - an unknown story ID giving an error.
- [x] 3.2 Add `start(main, change, { hint })`, with I/O through `deps`, per design.md:
  - config with the ownership check;
  - story validation;
  - the uncommitted change folder (nothing is created);
  - creating the branch from `HEAD` and the epic worktree, and recreating only the worktree when the branch exists;
  - `.bobbin/.gitignore` through `ensureBobbinDir`;
  - the effective limit with its `note`;
  - each story's state, models and leftover info;
  - leftover fix worktrees listed separately;
  - `resumed`.

  Verify in temp git repos (`@epic-execution.start ...`) for the delta scenarios:
  - "First run";
  - "Invalid stories" (no branch and no worktree created);
  - "Uncommitted change folder";
  - "Epic worktree missing";
  - "Done story" (checkboxes ticked on the epic branch only);
  - "Hint above the ceiling" (hint 8, max 3 gives 3 with a note);
  - `sequential` gives 1;
  - a leftover story worktree reported with `changed` and `commitsAhead`;
  - the main checkout's branch and files unchanged (Story starts).
- [x] 3.3 Add `ready(main, change, { running, held, limit })` per design.md. Verify with `@epic-execution.start` tests:
  - "Overlapping stories" (one dispatched, the other `overlap`);
  - "Dependent story" (B waits with `depends` until A is ticked on the epic);
  - a dependent of a held story is `blocked-by-held`;
  - five independent stories with limit 3 and one running give two;
  - all done gives `done: true`;
  - only held and blocked stories left give `stuck: true`;
  - a story with a worktree but not in `--running` (waiting in the queue) is not dispatched, and its paths still block an overlapping story.

## 4. Story worktrees and worker brief
Story: prepare
Paths: plugin/lib/epic-prepare.js, test/lib/epic-prepare.test.js
Depends: start
Acceptance: `prepare` gives a fresh worktree on `bobbin-story/<id>` from the epic tip, removes only that story's gate count files, and returns a brief with the story text, paths, notes, tagging with the ID, story steps and the MCP line

- [x] 4.1 Create `plugin/lib/epic-prepare.js` with `discard(main, change, id)` and `prepare(main, change, id)` per design.md:
  - refuse when the story's worktree exists, and delete a leftover branch without a worktree;
  - delete the `.bobbin/gate/*.json` files whose `story` is the ID;
  - create the worktree from the epic tip;
  - return `worktree`, `base`, `paths` and `model`. A fix story gets the fix scope from the epic-lock delta and the `fixer` model.

  Verify in temp git repos (`@epic-execution.prepare ...`):
  - "Single-story change" (`.bobbin/epics/fix-login` and `.bobbin/worktrees/fix-login` without a clash);
  - "Stale counter from an earlier attempt";
  - "Parallel stories" (another story's count file is kept);
  - "Dependent story" (the new worktree contains a commit already on the epic);
  - `prepare` refuses with exit-1 semantics when the story's worktree exists, and leaves its files and commits untouched;
  - `discard` of a missing worktree succeeds;
  - an unknown story gives an error and creates nothing.
- [x] 4.2 Add the worker brief builder per design.md. Verify with `@epic-execution.prepare` tests:
  - the brief contains the story's `tasks.md` section verbatim and the absolute worktree path;
  - it contains the allowed paths, the top-level and component notes (a `{ file }` pointer becomes a read instruction), and `test_tagging` with `{id}` and `{id_safe}` replaced;
  - it contains the story steps with the ID filled in (the component steps for a fix story) and the result-block reminder;
  - "MCP entries passed" (`context7` and `playwright` named) and "No MCP".

## 5. Integration and merge
Story: merge
Paths: plugin/lib/epic-merge.js, test/lib/epic-merge.test.js
Depends: tagged-test, prepare
Acceptance: a story with green work becomes exactly one commit on `bobbin/<change>` with the code, its ticked checkboxes and a `Story: <id>` trailer, and its worktree and branch are gone

- [x] 5.1 Create `plugin/lib/epic-merge.js` with `integrate(main, change, id)` and the stages `budget`, `empty`, `commit`, `conflict`, `paths` and `untagged` from design.md, using `gate.hasTaggedTest` on `diffFiles` against the epic. Verify in temp git repos (`@epic-execution.merge ...`):
  - "Worker finished" (committed with the trailer, rebased, clean);
  - "Done after the budget" (`stage: budget`, nothing committed);
  - "Rebase conflict" (`stage: conflict`, rebase aborted, worktree clean on its own commit);
  - "Path violation" (`stage: paths` listing the file);
  - "Missing tagged test";
  - "Story in a component without tests";
  - "Fix story needs no tagged test";
  - "Fix edits the plan" (`stage: paths`);
  - work already committed after a resume is not committed twice;
  - after success `tier.js component` preconditions hold (clean, rebased).
- [x] 5.2 Add `merge(main, change, id)` and `commitPlan(main, change)` per design.md. Verify with `@epic-execution.merge` tests:
  - "Clean integration": one new epic commit with the code, only this story's boxes changed from `[ ]` to `[x]`, the `Story:` trailer, and the worktree and branch removed;
  - a fix story ticks nothing;
  - `merge` refuses a story that is not exactly one commit ahead of the epic tip, and changes nothing;
  - "Story discarded" (after `discard`, no box of that story is ticked on the epic);
  - `commitPlan` commits valid edits under the change folder (`tasks.md` and a spec delta), refuses invalid stories, and refuses when a file outside the change folder is dirty in the epic worktree.

## 6. Epic script
Story: script
Paths: plugin/scripts/epic.js, test/packaging/epic.test.js, test/packaging/inventory.test.js, docs/design.md
Depends: merge
Acceptance: `node plugin/scripts/epic.js start demo` in a temp repo prints one JSON line and exits 0; a full start, prepare, integrate, merge cycle leaves one `Story:` commit on `bobbin/demo`

- [x] 6.1 Create `plugin/scripts/epic.js`, a thin script over the three modules:
  - the subcommands `start`, `ready`, `prepare`, `integrate`, `merge`, `discard` and `commit-plan` with the arguments from design.md;
  - one JSON line on stdout;
  - exit 0 ok, 1 a reported problem, 2 an error. Bad arguments and thrown exceptions print `{ ok: false, error }`.

  Verify with `test/packaging/epic.test.js` (`@epic-execution.script ...`), which spawns the script against a temp repo with a two-story change:
  - a whole cycle (start, ready, prepare, a file edit standing in for the worker, integrate, merge) ends with the expected epic commit;
  - "Bad arguments" (an unknown subcommand and an unknown story both exit 2 and change nothing);
  - invalid stories exit 1.
- [x] 6.2 Add `scripts/epic.js` to the inventory in `test/packaging/inventory.test.js`. The existing require check then covers it (the scenario "Epic script on a fresh machine"). Verify `node --test test/packaging/inventory.test.js` passes.
- [x] 6.3 Document the epic script in `docs/design.md` §8 and §10:
  - the subcommands;
  - IDs only;
  - where config and stories are read from;
  - the integrate stages;
  - gate counter matching by story;
  - the overlap rule;
  - the fix-story scope.

  Also describe the fix-story attempts and numbering in §11. Verify each statement matches a test name in 3.x to 6.1, and that `node --test` passes from the repo root.

## 7. Conductor skill and run command
Story: conductor
Paths: plugin/skills/conductor/SKILL.md, plugin/commands/run.md, test/packaging/conductor.test.js, README.md
Depends: script

- [x] 7.1 Replace `plugin/skills/conductor/SKILL.md` with the conductor loop from design.md, steps 1 to 9:
  - start and the planning offer;
  - resume;
  - dispatch through `Agent` with `subagent_type: "bobbin:bobbin-worker"`, the model and `run_in_background: true`;
  - reading the result block;
  - integrate, then tier 2 and tier 3 through `node "${CLAUDE_PLUGIN_ROOT}/scripts/tier.js"` in background Bash, with the busy epic;
  - retries and escalation;
  - the lock and fix stories;
  - the failure-dialogue questions and decisions;
  - the usage-limit fallback;
  - headless stops;
  - the finish message.

  The skill calls `node "${CLAUDE_PLUGIN_ROOT}/scripts/epic.js"` for every git step and runs no git write command itself. Verify with `test/packaging/conductor.test.js` (`@epic-execution.conductor ...`):
  - the frontmatter has `name: conductor` and a description;
  - the body names every `epic.js` subcommand and both `tier.js` forms;
  - it names `bobbin:bobbin-worker` and `run_in_background`;
  - it contains no `git commit`, `git rebase`, `git merge` or `git worktree` command;
  - it names each failure-dialogue option (retry with a note, edit or split, fix the spec and re-plan, skip, stop).
- [x] 7.2 Replace `plugin/commands/run.md` so it hands `$ARGUMENTS` (`<change> [sequential | <n>]`) to the conductor skill and holds no logic of its own. Update the README status line to say that `/bobbin:run` and the conductor are implemented, and that `/bobbin:go` and `/bobbin:report` are still placeholders. Verify with a `@epic-execution.conductor` test that `run.md` keeps its `argument-hint`, names the conductor skill and no longer says "placeholder", and run `node --test` from the repo root.

## 8. Headless check
Story: headless
Paths: docs/design.md, plugin/agents/bobbin-worker.md, plugin/lib/epic-prepare.js, test/lib/epic-prepare.test.js, test/packaging/worker.test.js
Depends: conductor

- [x] 8.1 Make a stable copy of `plugin/` outside the repo. Make a scratch git repo with a `bobbin.yaml`: a `core` component with `node --test` story and component steps, a `full` step, and `tests` globs. Commit a change `demo` with two independent stories, each adding one small function and a tagged test. Run `claude -p "/bobbin:run demo" --plugin-dir <copy> --allowedTools Agent Skill Read Glob Grep Edit Write "Bash(node:*)" "Bash(git:*)"` (`/bobbin:setup` is still a placeholder, so the tools are listed by hand; the prompt goes first, design.md §18). This is the first check that `-p` waits for background Agent results; only background Bash was confirmed so far. Auto mode may refuse the nested run (design.md §18); if it does, ask the human to allow it, and never bypass permissions. Record from the transcript and git:
  - whether both workers ran in the background with the chosen model;
  - whether `bobbin/demo` ends with two `Story:` commits and both stories ticked;
  - whether tier 3 ran after each merge;
  - whether the worktrees are gone.
- [x] 8.2 In the same scratch setup, make one story's test fail on purpose (its steps can never pass) with `retries: { worker: 1, escalator: 0, max_failed_verifications: 1 }`, and run headless again. Record:
  - how `claude -p` presented the question, which answers design.md's open question;
  - whether the session ended with a summary naming the story, the stage and the reason (scenario "Failure in headless mode");
  - whether the branch and worktrees were left as they were.

  Write both findings, with the Claude Code version, in the "Observed in a headless test" notes of `docs/design.md` §18. Verify the notes name the version. If the question hung instead of ending the session, record that and note the `--headless` hint follow-up from design.md's Risks.
- [x] 8.3 Added after the first headless runs (user decision, 2026-12-19): workers chained extra commands (`pwd`, `ls`, `cat`, `mkdir`, `; echo`), so narrow allow rules never matched. Make the brief show each story or component step as one ready-to-run line `cd "<worktree>" && <step>` with "run exactly as shown, nothing added", and add a worker rule to run steps exactly as shown and to use Read, Glob, Grep, Write and Edit instead of `ls`, `cat`, `pwd`, `mkdir`, `echo` and `find`. Verify with `@epic-execution.headless` tests in `test/lib/epic-prepare.test.js` and `test/packaging/worker.test.js`, `node --test` from the repo root, and a headless rerun of 8.1 allowing only `cd`, `node` and `git` for the shell.
