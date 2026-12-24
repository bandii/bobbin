# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Worker writes no wording tests
The worker instructions SHALL forbid a test that only checks that a prose file holds certain words or headings.

#### Scenario: Story edits only prose
- **WHEN** a worker's story changes only a guide in `docs/`
- **THEN** the worker adds no test and reports `done` when the story steps pass
