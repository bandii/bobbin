# epic-execution Specification

## Purpose

Defines how `/bobbin:run` executes one OpenSpec change inside the user's Claude Code session: the session is the conductor, workers build stories in parallel worktrees, and the conductor alone commits and merges. The change's `tasks.md` and git are the only state.

## Requirements

### Requirement: Run command and parallelism hint
`/bobbin:run <change>` SHALL run in the user's current session and accept an optional hint: `sequential` for one worker, a number for at most that many workers, or none for as many as are applicable. The effective limit SHALL never exceed `parallel.max_workers`.

#### Scenario: Default
- **WHEN** the user runs `/bobbin:run add-upload` with no hint and five independent stories are ready
- **THEN** at most `max_workers` workers start

#### Scenario: Sequential
- **WHEN** the user passes `sequential`
- **THEN** only one worker runs at a time

#### Scenario: Hint above the ceiling
- **WHEN** the user passes 8 and `max_workers` is 3
- **THEN** at most 3 workers run and the conductor says so

### Requirement: Start of a run
Before any work, the conductor SHALL validate `bobbin.yaml` and the change's stories. If branch `bobbin/<change>` does not exist, it SHALL require the change folder to be committed and SHALL create the branch from the current commit of the main checkout.

#### Scenario: First run
- **WHEN** the stories are valid and no epic branch exists
- **THEN** branch `bobbin/<change>` exists and the conductor lists the stories and their order

#### Scenario: Invalid stories
- **WHEN** story validation fails
- **THEN** nothing is created, the problems are shown, and the run offers its planning step (see change-planning)

#### Scenario: Invalid config
- **WHEN** `bobbin.yaml` is missing or invalid
- **THEN** nothing is created, the errors are shown, the run points to `bobbin.yaml` or `/bobbin:setup` and stops, and the planning step is not offered

#### Scenario: Uncommitted change folder
- **WHEN** `openspec/changes/add-upload/tasks.md` has uncommitted edits in the main checkout and no epic branch exists
- **THEN** nothing is created, the conductor names the uncommitted files and asks the human to commit them, and the run starts only after they are committed

### Requirement: State comes from tasks.md and git
The conductor SHALL read the stories from `tasks.md` on the epic branch. A story SHALL count as done when all its checkboxes are ticked there, as running when its worktree exists, and as to do otherwise. Bobbin SHALL keep no other record of story state.

#### Scenario: Done story
- **WHEN** every checkbox of story `parser` is ticked on `bobbin/add-upload`
- **THEN** the conductor treats `add-upload.parser` as done and does not dispatch it

### Requirement: Epic worktree and story worktrees
The conductor SHALL keep the epic branch checked out in `.bobbin/epics/<change>` and create one worktree per story at `.bobbin/worktrees/<story-id>` on branch `bobbin-story/<story-id>` from the current epic tip. Story branches SHALL NOT be nested under the epic branch name, because git cannot hold `bobbin/<change>` and `bobbin/<change>/<key>` at once. The user's main checkout SHALL stay untouched.

#### Scenario: Story starts
- **WHEN** a story is dispatched
- **THEN** its worktree is created from the epic tip and the main checkout's branch and files are unchanged

#### Scenario: Single-story change
- **WHEN** change `fix-login` has one story, so its story ID is `fix-login`
- **THEN** the epic is in `.bobbin/epics/fix-login` on `bobbin/fix-login` and the story in `.bobbin/worktrees/fix-login` on `bobbin-story/fix-login`, without clashing

### Requirement: Dispatch rules
The conductor SHALL dispatch only stories that are to do and whose `Depends` stories are done, and SHALL NOT run two stories at once when their allowed paths overlap. It SHALL start no new worker while a landing call or a full run is in progress on the epic branch. Each worker SHALL receive the story text, its story ID, the absolute worktree path, the allowed paths, the notes (see "Notes in worker instructions"), the test-tagging instruction with the change name filled in, and notes from earlier failed attempts.

#### Scenario: Overlapping stories
- **WHEN** two ready stories have overlapping `Paths`
- **THEN** one runs and the other waits until the first is merged or has failed

#### Scenario: Dependent story
- **WHEN** story B depends on story A
- **THEN** B is dispatched only after A is done, and B's worktree contains A's merged work

#### Scenario: Full run in progress
- **WHEN** a story is ready while the full steps run on the epic branch
- **THEN** it is dispatched only after the full run has passed

#### Scenario: Tagging instruction names the change
- **WHEN** story `add-upload.parser` is dispatched
- **THEN** its brief asks for the tag `add-upload` on every test it adds or changes, and says that a tag of another change already on the test stays and the new tag goes next to it

### Requirement: Workers do not merge
Workers SHALL edit files only, run the story steps, and finish with a result block of `STORY: <id>`, `RESULT: done | blocked | failed` and a reason. Only the conductor SHALL commit, rebase, merge and edit `tasks.md`. When the verify gate's count file for a worker is marked used up, the conductor SHALL treat that attempt as failed, whatever the worker's `RESULT:` line says.

#### Scenario: Worker finished
- **WHEN** a worker returns `RESULT: done`
- **THEN** the conductor commits its work in the story worktree and queues the story for integration

#### Scenario: Done after the budget
- **WHEN** a worker's gate count file is marked used up and the worker still reports `RESULT: done`
- **THEN** the conductor counts the attempt as failed and does not queue the story

### Requirement: Merge queue
The conductor SHALL integrate finished stories one at a time: rebase on the epic tip, check the diff against the allowed paths and, for components with `tests` globs when the diff holds a file that does not end in `.md`, for an added test line carrying the change tag as the verify gate defines it, run the component tier, tick the story in `tasks.md` in the same commit, fast-forward the epic branch, remove the story worktree and run the full tier. The commit SHALL carry a `Story: <id>` trailer.

#### Scenario: Clean integration
- **WHEN** a queued story rebases cleanly and its component tier passes
- **THEN** one commit with the code, the ticked checkboxes and the `Story:` trailer reaches the epic branch, the worktree is removed, and the full tier runs

#### Scenario: Rebase conflict
- **WHEN** the rebase conflicts
- **THEN** the story counts a failed attempt and is retried from the new epic tip

#### Scenario: Path violation
- **WHEN** the diff contains files outside the allowed paths
- **THEN** nothing is merged and the conductor asks the human

#### Scenario: Story discarded
- **WHEN** a story fails and is discarded
- **THEN** none of its checkboxes is ticked on the epic branch

#### Scenario: Story in a component without tests
- **WHEN** a story changes only files of components with `tests: none`
- **THEN** the merge queue does not require a tagged test

#### Scenario: Fix story needs no tagged test
- **WHEN** fix story `add-upload.fix-1` is integrated
- **THEN** the merge queue does not require a tagged test, ticks no checkbox, and its commit carries `Story: add-upload.fix-1`

#### Scenario: Missing tagged test
- **WHEN** a story changes `src/Upload/Parser.cs` and `test/Upload/ParserTests.cs` in a component with `tests` globs, and no line it adds to the test file carries the change tag
- **THEN** nothing is merged and the story counts a failed attempt with "no tagged tests"

#### Scenario: Prose-only story
- **WHEN** the diff of a story holds only `.md` files in a component with `tests` globs
- **THEN** the merge queue does not require a tagged test

### Requirement: Model choice per story
The conductor SHALL take a story's worker and escalator models from the components its `Paths` fall in, using each component's `models` with the top-level `models` as fallback. When the components give different models, it SHALL use the strongest of them. Fix stories SHALL use the fixer models as epic-lock describes. The conductor SHALL pass the model to each worker it starts and say which model it chose.

#### Scenario: Story in one component
- **WHEN** a story's paths lie in `core` and `core` sets `models: { worker: opus }`
- **THEN** its worker starts with `opus`

#### Scenario: Story across components
- **WHEN** a story's paths lie in `web` (worker `haiku`) and `api` (worker `sonnet`)
- **THEN** its worker starts with `sonnet`

### Requirement: Retries and escalation
After a failed attempt the conductor SHALL start a fresh worktree and retry with the story's worker model until `retries.worker` attempts are used, then run `retries.escalator` attempts with the story's escalator model, passing the failure notes. After that the story fails. Attempt counts SHALL live in the session; a new session starts them again.

#### Scenario: Escalation
- **WHEN** the worker's attempts are used and the story is still red
- **THEN** a fresh worker starts with the story's escalator model and the full failure notes

### Requirement: Resuming a run
Running `/bobbin:run <change>` when the epic branch exists SHALL continue from it: done stories stay done, a leftover story worktree is inspected and reported before it is resumed or discarded, and the full tier SHALL run on the epic branch before anything is merged. A leftover story that the human chose to integrate SHALL land only after that full run has passed.

#### Scenario: Interrupted session
- **WHEN** a previous session died while a story was running and the user runs the command again
- **THEN** the conductor inspects the story's worktree, tells the user what it found, runs the full tier, and continues

#### Scenario: Leftover story integrated
- **WHEN** the human chooses to integrate the leftover worktree of `add-upload.parser`
- **THEN** the full tier runs on the epic branch first, and the story lands after it has passed

#### Scenario: Epic worktree missing
- **WHEN** branch `bobbin/add-upload` exists but `.bobbin/epics/add-upload` was deleted
- **THEN** the conductor checks the branch out again in `.bobbin/epics/add-upload` and continues from it

### Requirement: Review readiness
When every story is done and the last full run is green, the conductor SHALL tell the human the epic branch is ready for review and suggest opening a pull request into the main branch. When the run had friction, the conductor SHALL first park its lesson lines and ask about them, as the `lessons-learned` capability describes.

#### Scenario: Epic complete
- **WHEN** the last story is merged and the full tier passes
- **THEN** the conductor reports the branch and the story count and suggests `/bobbin:report <change>`

#### Scenario: Epic complete after friction
- **WHEN** the last story is merged, the full tier passes, and one story needed a second attempt
- **THEN** the conductor parks its lesson lines and asks about each one before it reports that the branch is ready for review

### Requirement: Headless runs
In a headless session the conductor SHALL stop at the first point it would otherwise ask the human, leave the epic branch and worktrees as they are, and exit with a summary. When the run had friction, the conductor SHALL park its lesson lines before it exits, and the summary SHALL list them.

#### Scenario: Failure in headless mode
- **WHEN** a story fails after all attempts in `claude -p`
- **THEN** the session ends with a summary naming the story, the stage and the reason

#### Scenario: Lessons in headless mode
- **WHEN** a headless run ends after a story failed once
- **THEN** the lesson lines are parked in `.bobbin/lessons/<change>.md`, and the summary lists them and says that the next interactive `/bobbin:run <change>` or `/bobbin:go <change>` asks about them

### Requirement: MCP entries in worker instructions
The conductor SHALL list the entries of the top-level `mcp` list (see project-config) in every worker's instructions, or say that workers may use no MCP tools, so a worker does not try tools the guard will block.

#### Scenario: MCP entries passed
- **WHEN** `bobbin.yaml` sets `mcp: [context7, playwright]`
- **THEN** each worker's instructions name `context7` and `playwright` as the only MCP servers it may use

#### Scenario: No MCP
- **WHEN** `bobbin.yaml` has no `mcp` list
- **THEN** each worker's instructions say it may use no MCP tools

### Requirement: Prefer MCP tools for editing
When the `mcp` list is not empty, the conductor SHALL tell each worker to prefer the listed MCP servers' tools over `Bash` and the file tools for reading, searching, editing and refactoring, whenever such a tool works on files inside the worker's worktree. The worker SHALL fall back to the file tools when the MCP tool would change files outside its worktree. This is guidance and not a guard.

#### Scenario: IDE server listed
- **WHEN** `mcp` names a server that offers a rename-symbol tool
- **THEN** the worker's instructions say to use it for a rename, not to edit each file

#### Scenario: Tool reaches outside the worktree
- **WHEN** an MCP edit tool resolves its paths in the main checkout and not in the worker's worktree
- **THEN** the worker uses `Edit` and `Write` instead

### Requirement: Overlapping paths
Two stories' paths SHALL count as overlapping when a path of one, with each wildcard replaced by a sample name, matches a path of the other, in either direction. A missed overlap SHALL only cost a rebase conflict, which counts as a failed attempt and is retried.

#### Scenario: Nested globs overlap
- **WHEN** story A has `src/Upload/**` and story B has `src/Upload/Parser.cs`
- **THEN** A and B do not run at the same time

#### Scenario: Separate folders
- **WHEN** story A has `src/Upload/**` and story B has `src/Api/**`
- **THEN** A and B may run at the same time

### Requirement: Gate counter per attempt
Before each attempt of a story, the conductor SHALL remove the verify gate's count files that name that story. After the worker returns, a count file that names the story and is marked used up SHALL make the attempt failed.

#### Scenario: Stale counter from an earlier attempt
- **WHEN** attempt 1 of `add-upload.parser` used up its budget and attempt 2 starts
- **THEN** attempt 1's count file is removed before attempt 2 starts, and attempt 2 is judged only by its own count file

#### Scenario: Parallel stories
- **WHEN** `add-upload.parser` and `add-upload.model` run at the same time and only the parser's count file is marked used up
- **THEN** only the parser's attempt counts as failed

### Requirement: Epic cleanup
The epic script's `cleanup <change>` SHALL remove the epic worktree, the epic branch, the change's story worktrees and branches, the gate files of its stories, and the change's parked lessons file. It SHALL remove them only when the epic branch is absent or an ancestor of the current branch, no story worktree is left, and no task of the change is unticked. Otherwise it SHALL remove nothing and report the reasons, unless `--force` is given.

#### Scenario: Merged epic
- **WHEN** `bobbin/add-upload` is an ancestor of the current branch and no story worktree is left
- **THEN** `cleanup add-upload` removes `.bobbin/epics/add-upload`, `bobbin/add-upload` and the gate files of `add-upload` stories, and reports `epic: merged`

#### Scenario: Parked lessons removed
- **WHEN** `bobbin/add-upload` is merged and `.bobbin/lessons/add-upload.md` exists
- **THEN** `cleanup add-upload` removes the file and names it in what it removed, and `--dry-run` names it without removing it

#### Scenario: Unmerged or squash-merged epic
- **WHEN** `bobbin/add-upload` is not an ancestor of the current branch, for example after a squash merge
- **THEN** `cleanup add-upload` removes nothing, reports `epic: unmerged` with the files whose content differs in the current branch, and exits 1

#### Scenario: Leftover story worktree
- **WHEN** `.bobbin/worktrees/add-upload.parser` still exists
- **THEN** `cleanup add-upload` removes nothing, names the story, and exits 1

#### Scenario: Run in progress
- **WHEN** a run of `add-upload` just started, so `bobbin/add-upload` equals the current branch, and its tasks are unticked
- **THEN** `cleanup add-upload` removes nothing, reports the unticked tasks, and exits 1

#### Scenario: Forced cleanup
- **WHEN** `cleanup add-upload --force` runs with an unmerged epic and a leftover story worktree that has uncommitted files
- **THEN** it removes both worktrees and both branches

#### Scenario: Other changes untouched
- **WHEN** `cleanup add-upload` runs and change `add-export` has an epic worktree, gate files and a parked lessons file
- **THEN** nothing of `add-export` is removed

### Requirement: Skills in worker instructions
Every worker's instructions SHALL say which skills the worker may use. With a `skills.worker` list (see project-config) they SHALL name its entries as the only skills, or say that the worker may use no skills when the list is empty. Without the list they SHALL say that any skill except `bobbin:` skills is allowed and that the notes say which to use. The escalator and the fixer get the same text. The `skills.planning` list SHALL NOT appear.

#### Scenario: Skills passed
- **WHEN** `bobbin.yaml` sets `skills: { worker: [db-migration, my-plugin:api-style] }`
- **THEN** each worker's instructions name `db-migration` and `my-plugin:api-style` as the only skills it may use

#### Scenario: No worker skills
- **WHEN** `bobbin.yaml` sets `skills: { worker: [] }`
- **THEN** each worker's instructions say it may use no skills

#### Scenario: No worker list
- **WHEN** `bobbin.yaml` has no `skills.worker` list, even when it has a `skills.planning` list
- **THEN** each worker's instructions say it may use any skill except `bobbin:` skills and point to the notes

### Requirement: Notes in worker instructions
Every worker's instructions SHALL hold the overall notes, the worker notes and the notes of the story's components, in this order. A pointer SHALL become an instruction to read the file in the worker's worktree. The instructions SHALL say that notes do not lift the worker's rules. The conductor notes SHALL NOT appear. The escalator and the fixer SHALL get the same overall and worker notes.

#### Scenario: Worker note names a skill
- **WHEN** `notes.worker` is "Use my-plugin:debug when a test fails"
- **THEN** each worker's instructions hold that text unchanged

#### Scenario: Worker prompt file
- **WHEN** `notes.worker` is `{ file: docs/prompts/worker.md }`
- **THEN** each worker's instructions say to read that file in its worktree

#### Scenario: Conductor note stays out
- **WHEN** `notes.conductor` is set
- **THEN** no worker's instructions hold its text or its path

### Requirement: Conductor follows its notes
At the start of a run the conductor SHALL get the overall notes and then the conductor notes, and SHALL follow them for the whole run. A pointer SHALL become an instruction to read the file in the main checkout. The worker notes SHALL NOT be given to the conductor as its own notes.

#### Scenario: Review before ready
- **WHEN** `notes.conductor` says to run a review skill on the epic branch before the branch is reported as ready
- **THEN** the conductor runs the skill after the last green full run and shows its findings with the report

#### Scenario: No notes
- **WHEN** `bobbin.yaml` has no `notes`
- **THEN** the run works as before

### Requirement: Notes do not lift the conductor's rules
Notes SHALL only add steps or guidance. The conductor SHALL NOT follow a part of a note that removes a check, a merge rule or a question to the human, and SHALL say so. A skill that a note names SHALL NOT lift these rules. Its findings SHALL be shown to the human and SHALL NOT count as a failed attempt.

#### Scenario: Note asks to skip tests
- **WHEN** `notes.conductor` says to skip the full test run
- **THEN** the full run still happens and the conductor says that it did not follow that part

#### Scenario: Named skill is missing
- **WHEN** a note names a skill that is not installed
- **THEN** the conductor says so and continues the run

### Requirement: Landing in one call
The conductor SHALL run the merge queue steps of one story as one background call of the tier script: integrate, tier 2, merge and tier 3, in this order. The call SHALL stop at the first problem and return one result that names the stage. The conductor SHALL handle that stage as it handles the same problem from a single step. It SHALL use this call for stories, for fix stories and for a leftover story that the human chose to integrate.

#### Scenario: Story lands
- **WHEN** the worker of `add-upload.parser` returns `done`, and integrate, tier 2, merge and tier 3 all pass
- **THEN** the conductor made one call for these four steps, and it reads one result that shows the story merged and tier 3 passed

#### Scenario: Tier 2 fails inside the call
- **WHEN** tier 2 of `add-upload.parser` fails inside the call
- **THEN** nothing is merged, the result names the stage `component` with the failing step, and the story counts a failed attempt

#### Scenario: Path violation inside the call
- **WHEN** the diff of `add-upload.parser` holds a file outside its `Paths`
- **THEN** no test runs, nothing is merged, the result names the stage `paths` with the files, and the conductor asks the human

#### Scenario: Tier 3 fails inside the call
- **WHEN** the story merges and tier 3 then fails after its rerun
- **THEN** the result shows the story merged and names the stage `full` with the failing step, and the epic is locked as described in epic-lock

#### Scenario: Epic busy during the call
- **WHEN** the worker of `add-upload.api` fails while the landing call of `add-upload.parser` runs
- **THEN** the conductor runs no `discard` and starts no worker until the landing call has returned, and then handles the failed attempt

#### Scenario: Commit message rejected
- **WHEN** a `commit-msg` hook rejects the message inside the call
- **THEN** the result names the stage `commit`, the conductor rewrites the message and makes the call again, and no attempt is counted

### Requirement: Tier 3 left to the conductor
When a landing call has merged the story and could not finish tier 3, it SHALL say so in its result and exit with the waiting code. This SHALL happen when the full-run lock stays taken, and when too little time is left for tier 3. The conductor SHALL then start tier 3 on its own, keep the epic busy, and count no attempt.

#### Scenario: Lock taken by another change
- **WHEN** `add-upload.parser` merges inside the call while the full run of `add-search` holds the lock until the wait ends
- **THEN** the result shows the story merged and names `add-search` as the holder, the exit code is 3, and the conductor starts `tier.js full add-upload` in the background

### Requirement: Fixer warning at the start of a run
At the start of a run, the epic script SHALL report the "same fixer twice" warnings of the config validator (see project-config), and the conductor SHALL show them. The run SHALL continue.

#### Scenario: Same fixer on both levels
- **WHEN** component `api` and the top level both set `fixer: opus` and the user runs `/bobbin:run add-upload`
- **THEN** the conductor shows the warning that names `api` and `opus`, and the run starts

### Requirement: Worker writes no wording tests
The worker instructions SHALL forbid a test that only checks that a prose file holds certain words or headings.

#### Scenario: Story edits only prose
- **WHEN** a worker's story changes only a guide in `docs/`
- **THEN** the worker adds no test and reports `done` when the story steps pass
