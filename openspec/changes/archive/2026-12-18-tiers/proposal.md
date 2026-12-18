# Proposal

## Why

The `verification-tiers` spec defines three tiers. Only tier 1 exists, inside `verify-gate`. Tiers 2 and 3 are run by the conductor, which is next to build. Today the conductor has nothing to call for them:
- `steps.js` runs a list of steps, but it does not know which components a story affects, does not rerun a flaky step, and has no overall time limit.
- No git helper lists a story's committed changes against the epic tip.
- A skill cannot call `plugin/lib` directly.

Building this part first lets the conductor change concentrate on orchestration: dispatch, the merge queue and the epic lock.

## What Changes

- **Tier 2 selection.** The changed files are the story's committed diff against the epic tip, with both sides of a rename and deleted files included. The components are the owners of those files plus every component that **directly** depends on one of them, in config order. Indirect dependents are left to tier 3.
- **Flaky rerun.**
  - A failed tier 2 or tier 3 step is rerun once. A pass on the rerun counts as a pass and is reported as flaky.
  - A step that could not start (missing program, refused argument) is not rerun.
  - Tier 1 is unchanged and never reruns.
- **Overall time limit.**
  - A tier run stops itself before the shell tool's background limit (2 hours). It does this by shortening the current step's timeout, so a killed run never leaves processes behind and always prints a result.
  - It reports what was cut off.
- **Tier script** `plugin/scripts/tier.js`. The conductor calls it through Bash, for example `node <plugin>/scripts/tier.js component <story-id> --change <change>` or `... full <change>`.
  - It reads `bobbin.yaml` from the main checkout and runs the steps in the story or epic worktree.
  - It prints one JSON result: tier, components, each step's outcome and attempts, the failing step with its output tail, flaky steps, and any cut-off.
  - It exits 0 for pass, 1 for fail and 2 when the run could not start (invalid config, missing worktree, story not rebased on the epic tip).
  - It is a plugin-internal helper, like the hook scripts. It is not a user-facing CLI.
- **Docs.** `docs/design.md` §9 describes the entry script and how the conductor runs it in the background. The `plugin-packaging` spec allows plugin-internal Node scripts.

**Out of scope.** The conductor itself: when tiers run, the busy epic, the merge-queue pause, the epic lock and what is told to the human. The zero-test and allowed-path checks of the merge queue are also left out (epic-execution §10 step 2); the conductor change reuses the gate's tagged-test check for them. These requirements stay as specified and are built with `/bobbin:run`.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `verification-tiers`:
  - Tier 2 states where its changed files come from (the committed diff against the epic tip) and that only direct dependents run.
  - Tiers 2 and 3 report a result the conductor can read, with flaky steps marked.
  - Tiers 2 and 3 read `bobbin.yaml` from the main checkout, as the gate does, so a story cannot loosen its own checks.
  - Long-running steps get an overall limit under the shell tool's background maximum.
  - The flaky rerun skips steps that could not start.
- `project-config`: "Components selected by changed files" says *directly* depends, with a scenario for an indirect dependent.
- `plugin-packaging`:
  - A new requirement adds the tier script as an internal plugin script. It is started only by the plugin's skills, runs once, exits and keeps no state. The inventory's ban on a CLI, runner, daemon or server stays as written.
  - The no-shell and no-npm rules cover all plugin scripts, not only hooks.

## Impact

- Code:
  - new `plugin/lib/tiers.js` and `plugin/scripts/tier.js`;
  - `plugin/lib/steps.js` (rerun and deadline);
  - `plugin/lib/git.js` (committed diff against a base).
- Tests: `test/lib/steps.test.js`, `test/lib/tiers.test.js`, `test/lib/git.test.js`, `test/packaging/tier.test.js` (spawns the script against a temp repo) and `test/packaging/inventory.test.js`.
- Docs: `docs/design.md` §9 and the README status line.
- No new dependencies. `verify-gate` and tier 1 behavior are unchanged.
- Bootstrap note: `/bobbin:run` is still a placeholder, so this change is applied with `/openspec-apply-change`. Its `tasks.md` still uses the story format.
