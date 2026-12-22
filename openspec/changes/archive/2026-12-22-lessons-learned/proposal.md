# Proposal

## Why

Bobbin forgets a repository's traps between changes, so the same mistake costs a failed attempt, an escalation or a question on every change. For example, a plan names `node --test test/` again a week after a run learned that Node 24 needs file globs. Nothing carries such a lesson to the moment the next plan is written.

## What Changes

- At the end of a run with friction, the conductor drafts short lesson lines from what went wrong: failed attempts, verify-gate blocks, escalations, fix stories and the human's answers. A clean run drafts nothing.
- The conductor parks each suggested line in `.bobbin/lessons/<change>.md` through the epic script. When a human is present, it then asks about each line: add, edit or drop. A headless run only parks.
- Approved lines go into `openspec/lessons.md`, one committed file per repository. The human commits it.
- `/bobbin:run` asks about parked lines when it starts in an interactive session. The archive step of `/bobbin:go` asks about them before it archives, so an archived change leaves no parked lines behind. Parked lines never block an archive.
- The epic script's cleanup removes the parked file of the change.
- The planning step reads `openspec/lessons.md`. Setup offers one more `tasks` rule for `openspec/config.yaml`, so OpenSpec's own skills read it too.
- No new agent. The conductor drafts the lines itself. A review agent can come later.

## Capabilities

### New Capabilities

- `lessons-learned`: drafting, parking, approving and storing lessons about the target repository.

### Modified Capabilities

- `epic-execution`: the review message and the headless summary name the lessons, and the cleanup removes the parked file.
- `guided-flow`: the archive step asks about parked lessons first, and the commit includes `openspec/lessons.md`.
- `change-planning`: the planning step reads `openspec/lessons.md`.
- `project-setup`: setup offers a lessons rule for `openspec/config.yaml`.

## Impact

- Code: a new `plugin/lib/lessons.js`, a new `lessons` subcommand in `plugin/scripts/epic.js`, `parkedLessons` in the results of `epic.js start` and `go.js`, and `plugin/lib/epic-cleanup.js`, `plugin/lib/setup.js`.
- Skill and command texts: `plugin/skills/conductor/SKILL.md`, `plugin/commands/go.md`, `plugin/skills/planning/SKILL.md`, `plugin/commands/setup.md`.
- Tests: `test/lib/` and `test/packaging/`.
- Docs: `docs/design.md`, `README.md`, and `docs/ideas/lessons-learned.md` (no longer a parked idea).
- No new dependency. `bobbin.yaml` does not change.
