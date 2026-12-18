# Proposal

## Why

The `change-planning` spec says what happens when a change's `tasks.md` has no valid stories: a planning step rewrites it into stories, and the human reviews the edit. Today the `planning` skill is a placeholder. The story validator exists in `plugin/lib/validate-stories.js`, but a skill cannot call `plugin/lib` directly.

The conductor is next to build. Building the planning step first lets that change call a finished step, the same way the tiers change prepared the tier script. Until then a change written without the story rule (for example someone else's change) has to be fixed by hand.

## What Changes

- **Stories script** `plugin/scripts/stories.js`. It is an internal helper like `tier.js` and prints one JSON line:
  - `check <change>`: validates `bobbin.yaml` and the change's stories. It reports the problems in plain language, the stories it found, and the uncommitted files in the change folder (the conductor will refuse to start on those). When a planning copy exists, it also reports whether every task line was kept.
  - `snapshot <change>`: saves a copy of `tasks.md` under `.bobbin/planning/<change>/`. `snapshot <change> --remove` deletes the copy.
  - Exit 0 when everything passes, 1 when there are problems, 2 when the check cannot run.
- **Kept-lines check.** The script compares the current `tasks.md` with the copy. Every task (text and tick) and every other content line from the copy must still be there. It ignores task numbers, group headings and the `Story`/`Paths`/`Depends`/`Acceptance` lines, so splitting and renumbering pass. Dropping or rewording a task fails.
  Example: the copy has `- [ ] 2.3 Add the parser`. The new file has `- [ ] 3.1 Add the parser` → kept. The new file has `- [ ] 3.1 Add a parser` → fails and names the missing line.
- **Planning skill** `plugin/skills/planning/SKILL.md`, replacing the placeholder. The skill:
  - runs `check` and shows the problems;
  - asks before editing;
  - takes the snapshot;
  - reads the proposal, spec deltas, design, `tasks.md` and `bobbin.yaml`;
  - rewrites only `tasks.md`: it adds story lines, splits groups that span several components or independent behaviors, declares only real `Depends`, and orders groups by dependency;
  - repeats `check` until it passes;
  - removes the snapshot once every task line is kept (if it gives up while a line is missing, it keeps the copy and names the line);
  - explains each split in chat;
  - shows the `git diff` and asks the human to review and commit.

  It never commits and never edits `bobbin.yaml`. When a story needs a component that does not exist, it proposes one in chat and stops.
- **Docs.** `docs/design.md` §6 and §7 describe the script and the skill. The README status line names them.

**Out of scope.**
- `/bobbin:run` and `/bobbin:go` stay placeholders. These parts of `change-planning` and `epic-execution` are built with the conductor change and the guided flow, which will call the planning skill and `stories.js check`:
  - offering the planning step at the start of a run;
  - refusing to start while the change folder is uncommitted;
  - continuing after the commit.
- Until then the human starts the planning skill by asking for it. This adds no plan command.
- A change with no `tasks.md` is not planned from scratch. The skill says to finish the change's artifacts with OpenSpec first.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `change-planning`: two new requirements. The planning step checks the kept task lines against a copy of `tasks.md` in `.bobbin/`. It removes that copy only when the check passes or the user declines.
- `plugin-packaging`:
  - "Internal plugin scripts" allows the planning copy in `.bobbin/` as the only data a script leaves between calls.
  - A new requirement, "Stories script", adds the script and what its check reports.

## Impact

- Code:
  - `plugin/lib/validate-stories.js` (new `compareTaskLines`);
  - new `plugin/scripts/stories.js`;
  - `plugin/skills/planning/SKILL.md`.
- Tests: `test/lib/validate-stories.test.js`, new `test/packaging/stories.test.js`, and `test/packaging/inventory.test.js`. The skill is checked with a headless `claude -p --plugin-dir` run in a scratch repo.
- Docs: `docs/design.md` and `README.md`.
- No new dependencies. The validator's rules, the hooks and `tier.js` do not change.
- Bootstrap note: `/bobbin:run` is still a placeholder, so this change is applied with `/openspec-apply-change`. Its `tasks.md` still uses the story format.
