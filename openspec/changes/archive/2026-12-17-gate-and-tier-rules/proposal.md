# Proposal

## Why

A review of the specs after the `hooks` change found rules that contradict each other or the code: two different definitions of "a change run by Bobbin", a `done` that can pass after the failure budget is used up, a component with test steps but no `tests` globs that can never pass, and a git guard that blocks a list of commands and lets every other one through. The review also produced decisions about how Bobbin should work. This change records those decisions in the specs and brings the code in line.

## What Changes

- **Full tier after every merge.** The conductor runs the `full` steps (integration, UI and end-to-end tests) on the epic branch after every merge, not after every N merges. While they run the epic is busy: nothing merges and no new worker starts, so heavy suites do not compete with new work. Workers that are already running continue. **BREAKING:** `parallel.full_every_merges` is removed. A config that still sets it gets an "unknown setting" warning.
- **Every component declares its tests.** Each component in `bobbin.yaml` must have `tests` globs, or `tests: none` for parts without tests such as docs. Setup's validation and every other use of the config report a component with neither. **BREAKING** for configs that leave `tests` out. Bobbin's own `bobbin.yaml` is updated.
- **verify-gate:**
  - It checks only the components that own a changed file. Dependent components are covered by tier 2 and the full run.
  - The zero-test guard applies only to components with `tests` globs.
  - Once the failure budget is used up, the gate's verdict is final. The worker may stop, but the attempt counts as failed whatever its `RESULT:` line says.
- **archive-gate:** every change belongs to Bobbin.
  - A change without `tasks.md` or without valid stories is blocked.
  - An archive prompt without a change name is checked against the only active change. With several active changes it is blocked and asks for a name.
  - Leftover fix-story worktrees block too.
  - The squash-merge hint also says to remove the epic worktree.
  - Hints repeat the command the user typed.
- **worker-guard:** an allow-list instead of a block-list. A worker may run only read-only git commands, plus `restore` and `checkout -- <paths>`. Everything else is blocked, and so are the global options that can start other programs (`-c`, `--config-env`, `--exec-path`). The spec names the same wrappers and shells the code handles.
- **Story keys:** `fix-<n>` is reserved for the conductor's fix stories, and the story validator rejects it.
- **guided-flow:** archiving requires Bobbin stories, as in archive-gate.
- **Docs:** `docs/design.md`, `docs/quick-start.md` and `README.md` describe the new rules. A parked idea, user-defined agents (for example a docs writer with its own checks), is added under `docs/ideas/`.

**Out of scope.** The conductor itself, which is still a placeholder: the full-after-merge and pause rules are specified here and built with the conductor. User-defined agents stay a parked idea.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `verification-tiers`: tier 1 covers only the owning components. Tier 3 runs after every merge, with the epic busy while it runs.
- `epic-execution`: dispatch and merges pause during a full run. The merge queue's tagged-test check skips components with `tests: none`.
- `project-config`: `tests` is required (globs or `none`). `full_every_merges` is removed. Which tier uses dependent components is stated.
- `verify-gate`: owning components only, the zero-test guard follows `tests`, the budget verdict is final.
- `archive-gate`: every change is Bobbin's, plus the no-name rules, fix-story worktrees, hints and which checkout is read.
- `worker-guard`: an allow-list of read-only git commands, and the full list of wrappers and shells.
- `change-planning`: `fix-<n>` keys are reserved.
- `guided-flow`: the archive step requires Bobbin stories.

## Impact

- Code:
  - `plugin/lib/validate-config.js`: required `tests`, `tests: none`, no `full_every_merges`.
  - `plugin/lib/validate-stories.js`: the reserved key.
  - `plugin/lib/gate.js`: the zero-test guard follows `tests: none`.
  - `plugin/lib/git-command.js` and `plugin/hooks/worker-guard.js`: the allow-list.
  - `plugin/lib/archive.js`: the new archive rules.
- Config: `bobbin.yaml` (Bobbin's own) and `test/fixtures/config/bobbin.yaml`.
- Tests: the matching `test/lib/*.test.js` and `test/packaging/*.test.js` files.
- Docs: `README.md`, `docs/design.md`, `docs/quick-start.md` and a new `docs/ideas/user-agents.md`.
- Users: an existing `bobbin.yaml` without `tests` on a component stops validating until it adds globs or `tests: none`.
- No new dependencies.
