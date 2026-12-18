# Spec Delta

## ADDED Requirements

### Requirement: Kept task lines are checked
Before it edits `tasks.md`, the planning step SHALL save a copy of it under `.bobbin/`. When it is done editing, a check SHALL confirm that every checkbox line in the copy is still present in `tasks.md`, with the same text and the same tick, and so is every other content line. The check SHALL ignore task numbers, `##` headings and story lines. The planning step SHALL NOT finish successfully while this check fails.

#### Scenario: Split and renumbered
- **WHEN** the planning step moves `- [ ] 2.3 Add the parser` into a new group as `- [ ] 3.1 Add the parser` and adds `Story` and `Paths` lines
- **THEN** the check passes

#### Scenario: Task reworded
- **WHEN** the planning step changes `- [ ] 2.3 Add the parser` to `- [ ] 2.3 Add a parser`
- **THEN** the check fails, names the missing line, and the planning step restores it before it finishes

#### Scenario: Tick changed
- **WHEN** a task that was ticked in the copy is unticked after the edit
- **THEN** the check fails and names the task

#### Scenario: Verify text dropped
- **WHEN** the planning step drops an indented `Verify with ...` line below a task
- **THEN** the check fails and names the line

### Requirement: Planning copy removed only when safe
The planning step SHALL remove its copy of `tasks.md` only after the kept-lines check passes or the user declines the edit. If it stops while the check fails, it SHALL keep the copy and name the missing lines.

#### Scenario: Copy removed
- **WHEN** the planning step ends with the kept-lines check passing, or because the user declined the edit
- **THEN** no copy of `tasks.md` is left under `.bobbin/`

#### Scenario: Copy kept on failure
- **WHEN** the planning step gives up while a task line is still missing
- **THEN** the copy stays under `.bobbin/`, and the step names the missing lines and says where the copy is
