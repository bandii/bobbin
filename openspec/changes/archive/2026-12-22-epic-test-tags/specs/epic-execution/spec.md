## MODIFIED Requirements

### Requirement: Dispatch rules
The conductor SHALL dispatch only stories that are to do and whose `Depends` stories are done, and SHALL NOT run two stories at once when their allowed paths overlap. It SHALL start no new worker while a full run is in progress on the epic branch. Each worker SHALL receive the story text, its story ID, the absolute worktree path, the allowed paths, the project and component notes, the test-tagging instruction with the change name filled in, and notes from earlier failed attempts.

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

### Requirement: Merge queue
The conductor SHALL integrate finished stories one at a time: rebase on the epic tip, check the diff against the allowed paths and, for components with `tests` globs, for an added test line carrying the change tag as the verify gate defines it, run the component tier, tick the story in `tasks.md` in the same commit, fast-forward the epic branch, remove the story worktree and run the full tier. The commit SHALL carry a `Story: <id>` trailer.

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
