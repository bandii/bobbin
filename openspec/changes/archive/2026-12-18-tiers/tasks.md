# Tasks

## 1. Flaky rerun and deadline in the step library
Story: rerun
Paths: plugin/lib/steps.js, test/lib/steps.test.js
Acceptance: with `rerun: true` a step that fails once and then passes is reported as passed and flaky, a missing program is tried once, and a `deadline` stops a long step early with `cutOff: true`; without the options `runSteps` behaves as before

- [x] 1.1 Add the `rerun` option to `runSteps` in `plugin/lib/steps.js` per design.md:
  - add `started` (set on the child's `spawn` event) and `signal` to `runStep`'s result;
  - rerun a failed step once only when `started` is true;
  - add `attempts` and `flaky` to each result;
  - keep stopping at the first failure that remains;
  - keep `rerun: false` as the default.

  Verify with new tests in `test/lib/steps.test.js` named `@tiers.rerun ...` using `process.execPath -e` steps:
  - a step that fails on its first run and passes on its second (a marker file in a temp dir) gives `ok: true, attempts: 2, flaky: true`;
  - a step that always exits 1 gives `ok: false, attempts: 2`;
  - a missing program gives `attempts: 1` and "command not found";
  - on POSIX only (skipped on win32), a step that kills itself with `SIGKILL` on its first run and passes on its second gives `attempts: 2, flaky: true`;
  - without `rerun` the always-failing step runs once;
  - the existing `@hooks.runner` tests still pass.
- [x] 1.2 Add the `deadline` option (epoch ms) to `runSteps`:
  - each attempt runs with `timeout_minutes = min(own, remaining)`;
  - a timeout caused by the deadline sets `cutOff: true` and is not rerun;
  - a step with no time left is not started and gets a synthetic failed result with `cutOff: true`.

  Verify with `@tiers.rerun` tests:
  - a `setTimeout(()=>{},60000)` step with `timeout_minutes: 1` and a deadline 0.05 minutes away is stopped in under 10 s with `cutOff: true, attempts: 1`;
  - a second step after an expired deadline is reported as cut off and its program never starts (it would create a marker file).

## 2. Tier selection and tier runs
Story: select
Paths: plugin/lib/git.js, plugin/lib/tiers.js, test/lib/git.test.js, test/lib/tiers.test.js
Depends: rerun
Acceptance: for a story that changes only `core` where `api` depends on `core` and `web` on `api`, tier 2 runs the component steps of `core` then `api` (not `web`) in the rebased story worktree, with reruns, and returns the result shape from design.md

- [x] 2.1 Add `diffFiles(worktree, base)` to `plugin/lib/git.js`: `git diff --name-only --no-renames -z <base> HEAD`, giving `/` paths without duplicates. Verify with `test/lib/git.test.js` (`@tiers.select ...`) in a temp repo with a linked worktree on a branch off `main`, with commits that modify, add, delete and `git mv` files: the list holds the modified, added and deleted files and both paths of the move, and uncommitted edits are not listed.
- [x] 2.2 Create `plugin/lib/tiers.js` with `tier2Components(config, files)`: the owners from `steps.selectComponents` plus every component whose `depends_on` names an owner, in config order and without duplicates. Verify with `test/lib/tiers.test.js` (`@tiers.select ...`) against each scenario in the `project-config` and `verification-tiers` deltas:
  - "Dependent component runs";
  - "Indirect dependent not in tier 2" (`core` → `api` → `web` gives `core, api`);
  - "Moved file" (paths of `core` and `api` give both);
  - order follows the config even when the dependent is listed first.
- [x] 2.3 Add `runTier2({ cwd, story, change }, deps)` and `runTier3({ cwd, change }, deps)` to `tiers.js`. Follow the pattern of `gate.decide`: all I/O goes through `deps`, and `defaultDeps()` uses `git.js`, `gate.loadGateConfig` and `steps.runSteps`. Per design.md:
  - main checkout from `cwd`; config from the main checkout;
  - worktree `.bobbin/worktrees/<story>` or `.bobbin/epics/<change>`, which must exist;
  - tier 2 only: no uncommitted changes, and `bobbin/<change>` must be an ancestor of `HEAD`, otherwise `error`;
  - files from `diffFiles(worktree, 'bobbin/<change>')`;
  - steps tagged with their component, run with `{ rerun: true, deadline, id: story }`;
  - the result object and its `flaky` list as in design.md.

  Verify with stubbed-deps tests (`@tiers.select ...`) for:
  - "Dependent breakage" (failed `api` step → `ok: false`, `failed.component: "api"`);
  - "Story not rebased" (`error`, `runSteps` never called);
  - "Nothing to run" (`ok: true, steps: []`);
  - "Story edits bobbin.yaml" (config loaded from the main checkout path only);
  - "Run cannot start" (missing epic worktree → `error` naming the path);
  - a dirty story worktree → `error` naming the files;
  - an invalid config → `error`;
  - a flaky step listed in `flaky`;
  - tier 3 running `config.full` in the epic worktree with `component: null`.

## 3. Tier script script
Story: script
Paths: plugin/scripts/tier.js, test/packaging/tier.test.js, test/packaging/inventory.test.js, docs/design.md, README.md
Depends: select
Acceptance: `node plugin/scripts/tier.js component <story> --change <change>` in a temp repo prints one JSON result and exits 0, 1 or 2 for pass, failed step and run error

- [x] 3.1 Create `plugin/scripts/tier.js`, a thin script:
  - accept `component <story-id> --change <change>` and `full <change>`, plus `--deadline-minutes <n>` (default 110);
  - call `runTier2` or `runTier3` with `process.cwd()`;
  - print the result as one JSON line on stdout;
  - exit 0 when `ok`, 1 on a failed or cut-off step, 2 on `error`, bad arguments or a thrown exception (printed as `{ ok: false, error }`).

  Verify with `test/packaging/tier.test.js` (`@tiers.script ...`). It spawns the script against a temp repo with a `bobbin.yaml` (components `core` and `api`, where `api` depends on `core`, both with `node -e` component steps), an epic branch `bobbin/demo`, epic worktree `.bobbin/epics/demo`, and story worktree `.bobbin/worktrees/demo.a` on a committed branch. Cases:
  - green steps: exit 0, `components: ["core","api"]`;
  - a red `api` step: exit 1 with `failed.name`;
  - a step that fails once then passes: exit 0 with it in `flaky`;
  - the story branch not rebased after a new epic commit: exit 2;
  - `full demo` with a missing epic worktree: exit 2;
  - `--deadline-minutes 0.05` with a long step: exit 1, `cutOff: true`, and the step's child process gone;
  - an unknown subcommand: exit 2.
- [x] 3.2 Extend `test/packaging/inventory.test.js`:
  - require `scripts/tier.js`;
  - check that every `.js` file under `plugin/scripts/` and `plugin/hooks/` requires only Node built-ins or relative paths inside `plugin/`.

  Verify `node --test test/packaging/inventory.test.js` passes, and fails when a temporary `require('js-yaml')` is added to `tier.js`.
- [x] 3.3 Document the tier script in `docs/design.md` §9:
  - the call forms;
  - main-checkout config;
  - direct dependents only, and changed files from the committed diff with both sides of a rename;
  - the rebase and dirty-worktree errors;
  - the rerun rule (start failures are not rerun);
  - the 110-minute self-limit under the 2-hour background limit;
  - the JSON result and exit codes;
  - how the conductor will start it with Bash `run_in_background`.

  Also note in §3 or §16 that plugin scripts other than hooks are internal helpers, not a CLI, and update the README status line to name the tier script. Verify each statement matches a test name in 2.x or 3.1, and `node --test` passes from the repo root.

## 4. Headless check
Story: headless
Paths: docs/design.md
Depends: script

- [x] 4.1 Make a stable copy of `plugin/` outside the repo and a scratch git repo set up as in 3.1, with a `full` step `node -e "setTimeout(()=>{},150000)"` (`timeout_minutes: 5`). Run `claude -p --plugin-dir <copy>` and ask it to:
  - run `node <copy>/scripts/tier.js full demo` with Bash in the background;
  - wait for the completion notification;
  - report the parsed `ok` and `steps`.

  Record what the transcript under `~/.claude/projects/` shows, whatever the outcome; this task checks the session's behavior, not `tier.js`:
  - did the command run in the background past the 2-minute foreground limit;
  - did the completion notification reach the session and was the JSON result read, or did the headless session end before the task finished?

  Also give the same request through a temporary command file in the copy that calls `node "${CLAUDE_PLUGIN_ROOT}/scripts/tier.js" ...`, and record whether `${CLAUDE_PLUGIN_ROOT}` is expanded. Write both findings in the "Learned" notes of `docs/design.md`; they answer design.md's open question and inform headless runs (§13) for the conductor change. Verify the notes name the Claude Code version used.
