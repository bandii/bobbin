# verify-gate Specification

## Purpose

Ensures a Bobbin worker cannot report a story as done until the story's own tests pass, by checking every time a worker tries to finish (`SubagentStop` hook).

## Requirements

### Requirement: Applies to workers only
The gate SHALL act only when the hook input's `agent_type` is the Bobbin worker. For the main session and any other agent it SHALL allow the stop without effect.

#### Scenario: Main session stops
- **WHEN** the main session finishes and the input has no `agent_type`
- **THEN** the hook exits successfully and does nothing

#### Scenario: Other plugin's agent
- **WHEN** an agent with a different `agent_type` finishes
- **THEN** the hook allows it

### Requirement: Story identification
The gate SHALL read the story ID from a `STORY: <id>` line in the worker's final message and SHALL locate the story worktree at `.bobbin/worktrees/<id>`, not from the hook's working directory. A worker that finishes without that line SHALL be blocked with an instruction to state its story ID.

#### Scenario: Result block present
- **WHEN** the final message contains `STORY: add-upload.parser`
- **THEN** the gate runs the checks in the worktree for `add-upload.parser`

#### Scenario: Result block missing
- **WHEN** the final message has no `STORY:` line
- **THEN** the worker is blocked and told to finish with a `STORY: <id>` line

### Requirement: Only done is checked
The gate SHALL run its checks only for `RESULT: done`. A worker that finishes with `RESULT: blocked` or `RESULT: failed` and a reason SHALL be allowed to finish.

#### Scenario: Worker blocked
- **WHEN** the final message has `RESULT: blocked` and a reason
- **THEN** the gate allows the finish without running tests

### Requirement: Story-tier steps decide
For `RESULT: done` the gate SHALL run the `story` steps of every component that owns a file the story changed, in the story worktree, with the placeholders filled in (see project-config). Components that only depend on a changed component SHALL NOT be run by the gate. If any step fails or times out, the gate SHALL block the worker and return the step name and the tail of its output as the reason.

#### Scenario: Tests fail
- **WHEN** a story step exits non-zero
- **THEN** the worker is blocked and the reason contains the failing step and its output tail

#### Scenario: Tests pass
- **WHEN** all selected story steps pass
- **THEN** the worker may finish

#### Scenario: Step times out
- **WHEN** a story step runs longer than its `timeout_minutes`
- **THEN** the step and the processes it started are stopped, and the worker is blocked with the step name and "timed out"

#### Scenario: Dependent component not run
- **WHEN** a story changes only files of `core`, `api` depends on `core`, and both have story steps
- **THEN** the gate runs the story steps of `core` only

### Requirement: Zero-test guard
The gate SHALL fail a story when it changes a file that does not end in `.md`, its owning components include at least one with `tests` globs, and no line the diff adds to a file matching those globs carries the change tag, even if the runner reports success. Components with `tests: none` SHALL NOT require a tagged test. Fix stories SHALL be exempt from this guard and SHALL run their owning components' `component` steps instead of `story` steps.

#### Scenario: Filter matched nothing
- **WHEN** the story step exits with success but no added line in a changed test file carries the change tag
- **THEN** the gate blocks with the reason "no tagged tests for <change>" and names the story ID

#### Scenario: Tag in an added line
- **WHEN** story `add-upload.parser` adds the line `test('@add-upload parses a header', ...)` to a test file and its steps pass
- **THEN** the guard is satisfied

#### Scenario: pytest-style tag
- **WHEN** story `add-upload.parser` adds `@pytest.mark.add_upload` to a test file and its steps pass
- **THEN** the guard is satisfied

#### Scenario: Tag only in old lines
- **WHEN** story `add-upload.limits` edits a test file whose existing lines already carry `@add-upload`, and none of the lines it adds carries the tag
- **THEN** the gate blocks with "no tagged tests for add-upload"

#### Scenario: Fix story
- **WHEN** the story ID has the form `<change>.fix-<n>` and the selected components' `component` steps pass
- **THEN** the worker may finish without a tagged test

#### Scenario: Component without tests
- **WHEN** a story changes only files of a component with `tests: none` and that component's story steps, if any, pass
- **THEN** the worker may finish without a tagged test

#### Scenario: Mixed components
- **WHEN** a story changes files of `docs` (`tests: none`) and `core` (with `tests` globs) and adds no tagged line under `core`'s globs
- **THEN** the gate blocks with "no tagged tests for <change>"

#### Scenario: Prose-only story
- **WHEN** a story changes only `README.md` and `docs/guide.md` in a component with `tests` globs, adds no tagged line, and its steps pass
- **THEN** the worker may finish without a tagged test

#### Scenario: Prose-only story with a failing step
- **WHEN** a story changes only `.md` files and a story step fails
- **THEN** the worker is blocked with the step name and its output tail

#### Scenario: Prose and code
- **WHEN** a story changes `README.md` and `src/a.js` in a component with `tests` globs and adds no tagged line
- **THEN** the gate blocks with "no tagged tests for <change>"

### Requirement: Failed-verification budget
The gate SHALL count every block it gives a worker, keyed by `agent_id`, independent of the hook input's stop-retry flag, and SHALL keep the count in `.bobbin/gate/<agent_id>.json` in the main checkout. When the count reaches `retries.max_failed_verifications`, the gate SHALL block once more with the instruction to finish with `RESULT: failed` and the last failing step, mark the file as used up, and then allow the next finish. A passing check SHALL remove the worker's count file.

#### Scenario: Retry stop
- **WHEN** a worker is blocked once and finishes again with the retry flag set and the tests still failing
- **THEN** the gate counts a second failure and blocks again

#### Scenario: Budget used
- **WHEN** the failure count reaches the budget
- **THEN** the worker is told to report `RESULT: failed`, and the conductor counts the attempt as failed

#### Scenario: Stop after the final instruction
- **WHEN** a worker that has been told to report `RESULT: failed` finishes again
- **THEN** the gate allows the finish and the count file stays, marked as used up

#### Scenario: Pass after failures
- **WHEN** a worker fails once and then passes
- **THEN** the finish is allowed and `.bobbin/gate/<agent_id>.json` no longer exists

#### Scenario: Format problem counts
- **WHEN** a worker finishes without a `STORY:` line
- **THEN** the block counts toward the budget like a failing step

### Requirement: Safe failure modes
If `bobbin.yaml` is missing or invalid, or the worktree for the story does not exist, the gate SHALL block the worker with the reason and SHALL NOT crash. A `done` SHALL count as verified only when the gate's checks passed; a finish the gate allows after the budget is used up SHALL count as failed.

#### Scenario: Config invalid
- **WHEN** `bobbin.yaml` fails validation when a worker finishes with `RESULT: done`
- **THEN** the worker is blocked with the validation message, and the budget counts it

#### Scenario: Unexpected error
- **WHEN** the gate hits an unexpected error while checking a `done`
- **THEN** the worker is blocked with the error message

### Requirement: Configuration and changed files
The gate SHALL read `bobbin.yaml` from the main checkout, not from the story worktree, so a worker cannot change its own checks. It SHALL take the story's changed files from the worktree's uncommitted changes against its `HEAD`, including untracked files that git does not ignore.

#### Scenario: Worker edits bobbin.yaml
- **WHEN** a worker removes a story step from the worktree's `bobbin.yaml` and finishes with `RESULT: done`
- **THEN** the gate runs the steps from the main checkout's `bobbin.yaml`

#### Scenario: New test file
- **WHEN** the worker adds a new, untracked test file with a line that carries the change tag
- **THEN** the file counts as changed and satisfies the zero-test guard

### Requirement: Stories without checks or changes
A story whose owning components have no steps for its tier and all have `tests: none` SHALL pass without checks. A story with no changed files SHALL be blocked with the instruction to report `RESULT: blocked` with a reason if there is nothing to change.

#### Scenario: Docs-only story
- **WHEN** a story changes only files of a component with no story steps and `tests: none`
- **THEN** the worker may finish

#### Scenario: Nothing changed
- **WHEN** a worker reports `RESULT: done` and its worktree has no changes
- **THEN** the worker is blocked and the reason says no changed files were found

### Requirement: Time limit
The gate's hook registration SHALL allow it enough time to run story steps of the default length, and the gate SHALL stop each step at the step's own `timeout_minutes`.

#### Scenario: Long story step
- **WHEN** a story step needs eight minutes
- **THEN** Claude Code does not cancel the gate before the step finishes

### Requirement: Gate verdict is final
Once a worker's count file is marked used up, the gate SHALL let the worker stop whatever its `RESULT:` line says, without running checks, and SHALL keep the file. The attempt SHALL count as failed because of the file, not because of the worker's message, so a worker cannot turn a used-up budget into a `done`.

#### Scenario: Worker ignores the final instruction
- **WHEN** a worker whose count file is marked used up finishes with `RESULT: done`
- **THEN** the gate lets it stop, the count file stays marked as used up, and the conductor counts the attempt as failed

### Requirement: Change tag boundary
A line SHALL carry the change tag when it contains the change name or its `{change_safe}` form directly after `@`, a quote or `mark.`, and not followed by a letter, digit, `_`, `-` or `.`.

#### Scenario: Longer change name does not count
- **WHEN** the change is `add-upload` and the only added tagged line carries `@add-upload-v2`
- **THEN** the gate blocks with "no tagged tests for add-upload"

#### Scenario: Story-ID tag does not count
- **WHEN** the change is `add-upload` and the only added tagged line carries `@add-upload.parser`
- **THEN** the gate blocks with "no tagged tests for add-upload"

#### Scenario: Quoted and marker forms count
- **WHEN** the change is `add-upload` and an added line is `[Trait("epic", "add-upload")]` or `@pytest.mark.add_upload`
- **THEN** the line carries the change tag

#### Scenario: Bare word does not count
- **WHEN** the change is `report` and the only added line is `test('@x report the reason', ...)`
- **THEN** the gate blocks with "no tagged tests for report"

### Requirement: Block marker
Every block that the gate counts toward the failed-verification budget SHALL carry one marker line with the `agent_id` of the worker and the number of the failure. The gate SHALL write the marker itself and SHALL NOT ask the worker to repeat it. The marker SHALL contain no quote and no backslash, so that it stays the same inside escaped text.

#### Scenario: Failed step
- **WHEN** a story step of worker `a279` fails for the first time
- **THEN** the reason holds one marker line with agent `a279` and failure 1, and still names the step and its output tail

#### Scenario: Budget used up
- **WHEN** the third failure of worker `a279` uses up a budget of 3
- **THEN** the instruction to finish with `RESULT: failed` also holds the marker, with failure 3

#### Scenario: Allowed finish
- **WHEN** the gate allows a worker to finish
- **THEN** the gate writes no marker
