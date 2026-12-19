# Proposal

## Why

`/bobbin:run` and the conductor skill are still placeholders, so Bobbin cannot run a change yet. All of its parts exist now: the worker, the three hooks, the stories script and the tier script. This change builds the conductor on top of them. It covers the `epic-execution`, `epic-lock` and `failure-dialogue` specs (user decision: the full conductor in one change).

## What Changes

- **Epic script** `plugin/scripts/epic.js`, with its logic in three `plugin/lib/epic-*.js` modules. It handles the git and `tasks.md` steps that must be exact, so the skill does not improvise them. Like `tier.js`, it takes IDs only, prints one JSON line and keeps no state. Subcommands:
  - `start <change> [--hint ...]`: validate the config and stories, require a committed change folder, create the epic branch and epic worktree when missing, and list each story with its state, models and leftover worktree. It also gives the effective worker limit.
  - `ready <change> --running ... --held ...`: list the stories to dispatch next, using dependencies, path overlap and the limit.
  - `prepare <story-id> --change <change> [--fix]`: make a fresh story worktree from the epic tip, clear the story's stale gate counter files, and return the worker brief: story text, allowed paths, notes, tagging instruction, MCP entries and model.
  - `integrate <story-id> --change <change>`: check the gate budget, commit the worker's changes with the `Story:` trailer, rebase on the epic tip, check the allowed paths, and check for a tagged test.
  - `merge <story-id> --change <change>`: tick the story's checkboxes in the same commit, fast-forward the epic branch, and remove the worktree and story branch.
  - `discard <story-id> --change <change>`: remove a story worktree and its branch.
  - `commit-plan <change>`: validate and commit edits to the change folder in the epic worktree (the edit, split and re-plan answers of the failure dialogue).
- **Shared tagged-test check.** The gate's zero-test check moves into one function in `gate.js`, used by both the gate and the merge queue. Gate behavior is unchanged.
- **Conductor skill** (`plugin/skills/conductor/SKILL.md`) replaces the placeholder. It covers the session loop:
  - the planning offer;
  - dispatching `bobbin:bobbin-worker` subagents in the background with the chosen model;
  - the merge queue with tier 2 and tier 3 through `tier.js` in background Bash, and the busy epic;
  - retries and escalation;
  - the epic lock with fix stories;
  - the failure questions;
  - the usage-limit fallback to one worker;
  - resume and headless stops.
- **`/bobbin:run`** (`plugin/commands/run.md`) runs the conductor skill with the change name and hint instead of printing the placeholder text.
- **Spec gaps closed:**
  - how the conductor finds a worker's gate counter file;
  - what counts as overlapping paths;
  - which files a fix story may touch, and how many attempts it gets;
  - what happens to a leftover fix-story worktree and a missing epic worktree when a run resumes.
- **Docs.** `docs/design.md` §8, §10 and §11 describe the epic script. The README status line says the conductor is implemented.

**Out of scope.** `/bobbin:go` (guided-flow) and `/bobbin:report` (run-report) stay placeholders. Tier 1, `verify-gate`, `worker-guard`, `archive-gate`, `tier.js` and `stories.js` keep their behavior.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `epic-execution`:
  - The gate counter files are matched to a story by its ID and cleared before each attempt.
  - Overlapping paths are defined.
  - The start asks for a commit when the change folder has uncommitted files.
  - A resume recreates a missing epic worktree.
  - The merge queue skips the tagged-test check for fix stories.
- `epic-lock`: a new requirement fixes the scope of fix stories. They may touch any file a component owns except `bobbin.yaml` and the change folder. Their attempts all use the fixer model, they start at once without waiting for overlap or the worker limit, they are numbered per session, and a leftover fix-story worktree is discarded on resume.
- `plugin-packaging`: a new requirement adds the epic script as an internal plugin script.

## Impact

- Code:
  - new `plugin/lib/epic-start.js`, `plugin/lib/epic-prepare.js`, `plugin/lib/epic-merge.js` and `plugin/scripts/epic.js`;
  - `plugin/lib/gate.js` (the tagged-test check is extracted);
  - `plugin/lib/glob.js` (path overlap);
  - `plugin/skills/conductor/SKILL.md` and `plugin/commands/run.md` are rewritten.
- Tests:
  - `test/lib/epic-start.test.js`, `test/lib/epic-prepare.test.js`, `test/lib/epic-merge.test.js` and `test/lib/glob.test.js`, in temp git repos;
  - `test/lib/gate.test.js` (the existing `@hooks` gate tests must stay green);
  - `test/packaging/epic.test.js` (spawns the script);
  - `test/packaging/conductor.test.js` (skill and command content);
  - `test/packaging/inventory.test.js`.
- Docs: `docs/design.md` and `README.md`.
- No new dependencies. Git is used through `git.js` argument arrays only.
- Bootstrap: `/bobbin:run` is what this change builds, so it is applied with `/openspec-apply-change`. Its `tasks.md` still uses the story format. Later changes run under `/bobbin:run` from a stable plugin copy.
