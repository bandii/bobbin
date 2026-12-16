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
For `RESULT: done` the gate SHALL run the `story` steps of every component selected by the files the story changed, in the story worktree, with `{id}` substituted. If any step fails or times out, the gate SHALL block the worker and return the step name and the tail of its output as the reason.

#### Scenario: Tests fail
- **WHEN** a story step exits non-zero
- **THEN** the worker is blocked and the reason contains the failing step and its output tail

#### Scenario: Tests pass
- **WHEN** all selected story steps pass
- **THEN** the worker may finish

### Requirement: Zero-test guard
The gate SHALL fail a story whose diff adds or changes no file matching its components' `tests` globs that contains the story ID, even if the runner reports success. Fix stories SHALL be exempt from this guard and SHALL run their components' `component` steps instead of `story` steps.

#### Scenario: Filter matched nothing
- **WHEN** the story step exits with success but no changed test file contains the story ID
- **THEN** the gate blocks with the reason "no tagged tests for <id>"

### Requirement: Failed-verification budget
The gate SHALL count failed checks per worker instance, keyed by `agent_id`, independent of the hook input's stop-retry flag, and SHALL keep the count in `.bobbin/gate/<agent_id>.json` in the main checkout. When the count reaches `retries.max_failed_verifications`, the gate SHALL block once more with the instruction to finish with `RESULT: failed` and the last failing step, and then allow that finish.

#### Scenario: Retry stop
- **WHEN** a worker is blocked once and finishes again with the retry flag set and the tests still failing
- **THEN** the gate counts a second failure and blocks again

#### Scenario: Budget used
- **WHEN** the failure count reaches the budget
- **THEN** the worker is told to report `RESULT: failed`, and the conductor counts the attempt as failed

### Requirement: Safe failure modes
If `bobbin.yaml` is missing or invalid, or the worktree for the story does not exist, the gate SHALL block the worker with the reason and SHALL NOT crash or allow an unverified `done`.

#### Scenario: Config invalid
- **WHEN** `bobbin.yaml` fails validation when a worker finishes with `RESULT: done`
- **THEN** the worker is blocked with the validation message, and the budget counts it
