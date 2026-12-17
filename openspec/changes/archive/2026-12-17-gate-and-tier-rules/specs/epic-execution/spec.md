## MODIFIED Requirements

### Requirement: Dispatch rules
The conductor SHALL dispatch only stories that are to do and whose `Depends` stories are done, and SHALL NOT run two stories at once when their allowed paths overlap. It SHALL start no new worker while a full run is in progress on the epic branch. Each worker SHALL receive the story text, its story ID, the absolute worktree path, the allowed paths, the project and component notes, the test-tagging instruction with the story ID filled in, and notes from earlier failed attempts.

#### Scenario: Overlapping stories
- **WHEN** two ready stories have overlapping `Paths`
- **THEN** one runs and the other waits until the first is merged or has failed

#### Scenario: Dependent story
- **WHEN** story B depends on story A
- **THEN** B is dispatched only after A is done, and B's worktree contains A's merged work

#### Scenario: Full run in progress
- **WHEN** a story is ready while the full steps run on the epic branch
- **THEN** it is dispatched only after the full run has passed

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

### Requirement: Workers do not merge
Workers SHALL edit files only, run the story steps, and finish with a result block of `STORY: <id>`, `RESULT: done | blocked | failed` and a reason. Only the conductor SHALL commit, rebase, merge and edit `tasks.md`. When the verify gate's count file for a worker is marked used up, the conductor SHALL treat that attempt as failed, whatever the worker's `RESULT:` line says.

#### Scenario: Worker finished
- **WHEN** a worker returns `RESULT: done`
- **THEN** the conductor commits its work in the story worktree and queues the story for integration

#### Scenario: Done after the budget
- **WHEN** a worker's gate count file is marked used up and the worker still reports `RESULT: done`
- **THEN** the conductor counts the attempt as failed and does not queue the story
