## MODIFIED Requirements

### Requirement: Archive step
When every story is ticked and the epic branch is merged or does not exist, `/bobbin:go` SHALL offer to save the report into the change folder, then call OpenSpec's archive skill and ask the human to commit the result. A change without valid Bobbin stories SHALL go to the story check, not to the archive. `archive-gate` sees only typed prompts, so `/bobbin:go` SHALL first run the same archive check as the gate and SHALL NOT archive while it reports a problem.

#### Scenario: Finished change
- **WHEN** the epic branch is merged and every story is ticked
- **THEN** `/bobbin:go` offers `/bobbin:report <change> --save`, archives the change, and asks for a commit

#### Scenario: Archive check fails
- **WHEN** a story worktree of the change still exists
- **THEN** `/bobbin:go` shows the gate's problem and does not archive

#### Scenario: Ticked change without stories
- **WHEN** every task of a change is ticked but its `tasks.md` has no `Paths:` lines
- **THEN** `/bobbin:go` shows the story problems and offers the planning step instead of archiving
