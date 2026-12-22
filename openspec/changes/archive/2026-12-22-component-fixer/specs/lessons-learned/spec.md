# Spec Delta

## MODIFIED Requirements

### Requirement: Lessons only after friction
When a run ends, the conductor SHALL draft lesson lines only when the run had friction: a failed attempt, an escalation, a fix story, a held or skipped story, or a question to the human. A verify-gate block that the worker fixes in the same attempt SHALL NOT count as friction. A run without friction SHALL draft nothing. Runs that end with held or skipped stories SHALL also draft lessons.

#### Scenario: Run with a failed attempt
- **WHEN** story `parser` of `add-upload` failed once because `node --test test/` cannot find a module, and passed on the second attempt
- **THEN** the conductor drafts a lesson such as "Node 24: `node --test` needs file globs (`test/*.test.js`), not a folder"

#### Scenario: Clean run
- **WHEN** every story passed on its first attempt and nobody was asked a question
- **THEN** the conductor drafts no lesson and says nothing about lessons

#### Scenario: Run ends with a held story
- **WHEN** story `writer` is held after all attempts because the e2e tests use a fixed port
- **THEN** the conductor still drafts lessons from the run

#### Scenario: Gate block fixed by the worker
- **WHEN** the verify gate blocks the worker of `add-upload.parser` once, the worker fixes the test, every story passes on its first attempt, and nobody was asked a question
- **THEN** the conductor drafts no lesson

#### Scenario: Gate budget used up
- **WHEN** the verify gate blocks a worker until its budget is used up, so the attempt fails
- **THEN** the run had friction, because of the failed attempt
