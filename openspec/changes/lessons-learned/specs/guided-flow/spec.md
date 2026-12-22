# Spec Delta

## ADDED Requirements

### Requirement: Lessons before the archive
At the archive step, `/bobbin:go` SHALL ask about the change's parked lesson lines before it saves the report and archives, as the `lessons-learned` capability describes. Its commit request SHALL include `openspec/lessons.md` when it changed. Parked lines SHALL NOT block the archive. A headless call SHALL leave them parked and say so.

#### Scenario: Parked lessons before the archive
- **WHEN** the change is ready to archive and `.bobbin/lessons/<change>.md` holds two lines
- **THEN** `/bobbin:go` asks about each line, writes the added lines to `openspec/lessons.md`, archives, and asks the human to commit the report, the archive and `openspec/lessons.md` together

#### Scenario: Archive without asking about lessons
- **WHEN** the human archives the change with OpenSpec's archive skill directly, while lines are parked
- **THEN** the archive is not blocked, and the next cleanup removes the parked lines

#### Scenario: No parked lessons
- **WHEN** the change is ready to archive and has no parked lines
- **THEN** `/bobbin:go` says nothing about lessons and goes on to the report
