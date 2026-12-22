# lessons-learned Specification

## Purpose

Keeps short, human-approved lessons about the target repository in `openspec/lessons.md`, so the planning of the next change avoids mistakes that earlier runs already paid for.

## Requirements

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

### Requirement: Lessons about the repository only
A lesson SHALL be about the target repository and SHALL name what to do. It SHALL be one that would have saved an attempt, an escalation, a fix story or a question. General advice SHALL NOT be a lesson. A lesson about Bobbin itself SHALL NOT be parked or written to the memo; the conductor SHALL name it in its summary as a possible Bobbin issue.

#### Scenario: General advice
- **WHEN** the only finding of a run is that tests should be written carefully
- **THEN** the conductor drafts no lesson

#### Scenario: Lesson about Bobbin
- **WHEN** a run failed because the permission rule `Bash(node:*)` was missing
- **THEN** the summary names it as a possible Bobbin issue, and neither the parked file nor `openspec/lessons.md` holds it

### Requirement: Every suggestion is parked first
The conductor SHALL park each drafted lesson line through the epic script before it asks about it. Parked lines SHALL live in `.bobbin/lessons/<change>.md` in the main checkout. Each parked line SHALL carry the change name and the date.

#### Scenario: Headless run with friction
- **WHEN** a run of `add-export` in `claude -p` ends with friction
- **THEN** `.bobbin/lessons/add-export.md` holds the drafted lines, `openspec/lessons.md` is unchanged, and the summary lists the parked lines

#### Scenario: Session ends before the answer
- **WHEN** the human closes the session while the lesson question is open
- **THEN** the lines stay parked for the next interactive run or the archive step

### Requirement: The human approves each lesson
In an interactive session, the conductor and `/bobbin:go` SHALL ask about each parked line with three choices: add, edit or drop. Only added or edited lines SHALL be written to `openspec/lessons.md`. After the human has answered every line, the parked file of the change SHALL be removed. Bobbin SHALL NOT commit `openspec/lessons.md`.

#### Scenario: Lines added and dropped
- **WHEN** two lines are parked and the human adds the first and drops the second
- **THEN** `openspec/lessons.md` holds only the first line, the parked file is gone, and the human is asked to commit `openspec/lessons.md`

#### Scenario: Line edited
- **WHEN** the human chooses edit and types a new text
- **THEN** `openspec/lessons.md` holds the new text with the change name and date

### Requirement: Parked lines at the start of a run
When an interactive `/bobbin:run <change>` starts and the change has parked lines, the conductor SHALL ask about them before it dispatches a worker. A headless run SHALL leave them parked.

#### Scenario: Interactive resume after a headless run
- **WHEN** a headless run of `add-export` parked one line and the human then runs `/bobbin:run add-export` in an interactive session
- **THEN** the conductor asks about the line before the first worker starts

### Requirement: Memo format
`openspec/lessons.md` SHALL start with a title that says Bobbin writes it and the human may edit it. Lessons SHALL be one line each, grouped under `##` topic headings. A new lesson that says the same as an existing line SHALL replace that line. When the memo has more than about 30 lesson lines, the conductor or `/bobbin:go` SHALL say so and suggest which lines to remove.

#### Scenario: First lesson
- **WHEN** the human adds a lesson and `openspec/lessons.md` does not exist
- **THEN** the file is created with the title, a topic heading and the line

#### Scenario: Same lesson again
- **WHEN** a new line says the same as an existing line under `## Tests`
- **THEN** the existing line is replaced with the new text and date, and no second line is added

#### Scenario: Memo too long
- **WHEN** an added line makes the memo 31 lesson lines long
- **THEN** the human is told the memo is over its size and is shown the oldest lines as candidates to remove

### Requirement: Memo ownership hint
When `openspec/lessons.md` belongs to no component of `bobbin.yaml`, the epic script SHALL report it. The conductor or `/bobbin:go` SHALL tell the human that stories cannot change the memo and setup warns about it, and SHALL show the path to add to a component's `paths`. Bobbin SHALL NOT edit `bobbin.yaml`.

#### Scenario: Memo not owned
- **WHEN** the only component for OpenSpec files has `paths: ["openspec/changes/**", "openspec/specs/**"]`
- **THEN** the human is told that stories cannot change `openspec/lessons.md` and setup warns about it, and is shown the path to add
