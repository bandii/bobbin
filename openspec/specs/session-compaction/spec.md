# session-compaction Specification

## Purpose

Defines when Bobbin asks the host to compact the session, and what a compaction must keep.

## Requirements

### Requirement: Compaction at a pause point
When the main session ends its turn with the pause line of `/bobbin:go` as the last line, and that line says it is safe to compact, Bobbin SHALL ask the host to compact the session. It SHALL do so in Claude Code and in OpenCode, without a question to the human. It SHALL NOT ask for a compaction at any other time, for a worker session, or while background work of the session is known to run.

#### Scenario: Plan written
- **WHEN** `/bobbin:go add-upload` ends with the pause line for the written plan
- **THEN** the host compacts the session, and the summary keeps the change name and the command `/bobbin:go add-upload`

#### Scenario: Turn ends during a run
- **WHEN** the conductor ends its turn while two workers run in the background
- **THEN** there is no pause line and Bobbin asks for no compaction

#### Scenario: Line quoted in the text
- **WHEN** an answer quotes the pause line in the middle and ends with another sentence
- **THEN** Bobbin asks for no compaction

### Requirement: Compaction is never needed
No step of Bobbin SHALL wait for a compaction or need its summary. When the host refuses, fails, or lacks the feature, the session SHALL stay usable. Bobbin SHALL NOT ask again for the same message. `/bobbin:go` SHALL find the next step from OpenSpec, `tasks.md` and git, as it does in a new session.

#### Scenario: Usage limit during the compaction
- **WHEN** the model provider refuses the summary because the usage limit is reached
- **THEN** the conversation stays as it was, Bobbin does not ask again for that message, and `/bobbin:go add-upload` works after the limit resets

#### Scenario: Machine switched off during the compaction
- **WHEN** the host stops while it compacts, and the user opens the session again
- **THEN** the session has its earlier conversation, and `/bobbin:go add-upload` finds the right step

#### Scenario: Interrupted run
- **WHEN** the session stops while stories are being built, and the user calls `/bobbin:go add-upload` in the same or a new session
- **THEN** the run resumes from `tasks.md` and git

#### Scenario: Older Claude Code
- **WHEN** the installed Claude Code does not support hooks modules
- **THEN** the session is not compacted, the guards work as before, and the pause line still names the command to continue with

### Requirement: What a compaction keeps
When a session that used `/bobbin:go` or `/bobbin:run` is compacted for any reason, Bobbin SHALL add to the instructions of the summary what git does not record. That is the change name, attempts and failure notes per story, held stories, the worker limit, the epic lock and its reason, the fix counter, and the next command. It SHALL keep the instructions of the user. It SHALL NOT add anything in other sessions.

#### Scenario: Host compacts during a run
- **WHEN** the context is full while the conductor runs `add-upload`, and the host compacts by itself
- **THEN** the summary is asked to keep the attempts per story and the held stories

#### Scenario: User adds instructions
- **WHEN** the user types `/compact keep the API decision` in a session with a Bobbin run
- **THEN** the summary gets the user's text and Bobbin's text

#### Scenario: Session without Bobbin
- **WHEN** a session never used a Bobbin command and is compacted
- **THEN** Bobbin changes nothing

### Requirement: Conductor after a compaction
After a compaction during a run, the conductor SHALL read the state of the stories from the epic script again before it starts or lands anything. It SHALL take attempts and held stories from the summary. When the summary does not name them for an open story, it SHALL say so and count that story as in a new session.

#### Scenario: Attempts lost
- **WHEN** the summary does not say how many attempts `add-upload.parser` used
- **THEN** the conductor says so, and the story gets its full number of attempts again
