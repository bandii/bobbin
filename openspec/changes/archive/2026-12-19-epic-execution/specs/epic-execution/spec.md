## MODIFIED Requirements

### Requirement: Start of a run
Before any work, the conductor SHALL validate `bobbin.yaml` and the change's stories, and require the change folder to be committed. If branch `bobbin/<change>` does not exist, it SHALL create it from the current commit of the main checkout.

#### Scenario: First run
- **WHEN** the stories are valid and no epic branch exists
- **THEN** branch `bobbin/<change>` exists and the conductor lists the stories and their order

#### Scenario: Invalid stories
- **WHEN** story validation fails
- **THEN** nothing is created, the problems are shown, and the run offers its planning step (see change-planning)

#### Scenario: Uncommitted change folder
- **WHEN** `openspec/changes/add-upload/tasks.md` has uncommitted edits in the main checkout and no epic branch exists
- **THEN** nothing is created, the conductor names the uncommitted files and asks the human to commit them, and the run starts only after they are committed

### Requirement: Merge queue
The conductor SHALL integrate finished stories one at a time: rebase on the epic tip, check the diff against the allowed paths and, for components with `tests` globs, for a test containing the story ID, run the component tier, tick the story in `tasks.md` in the same commit, fast-forward the epic branch, remove the story worktree and run the full tier. The commit SHALL carry a `Story: <id>` trailer.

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
- **WHEN** a story changes `src/Upload/Parser.cs` and `test/Upload/ParserTests.cs` in a component with `tests` globs, and no changed test file contains the story ID
- **THEN** nothing is merged and the story counts a failed attempt with "no tagged tests"

### Requirement: Resuming a run
Running `/bobbin:run <change>` when the epic branch exists SHALL continue from it: done stories stay done, a leftover story worktree is inspected and reported before it is resumed or discarded, and the full tier SHALL run on the epic branch before anything is merged.

#### Scenario: Interrupted session
- **WHEN** a previous session died while a story was running and the user runs the command again
- **THEN** the conductor inspects the story's worktree, tells the user what it found, runs the full tier, and continues

#### Scenario: Epic worktree missing
- **WHEN** branch `bobbin/add-upload` exists but `.bobbin/epics/add-upload` was deleted
- **THEN** the conductor checks the branch out again in `.bobbin/epics/add-upload` and continues from it

## ADDED Requirements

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
