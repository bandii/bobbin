# Proposal

## Why

Bobbin's three hooks (`verify-gate`, `worker-guard`, `archive-gate`) are still placeholders from the bootstrap: each reads its input and lets everything through. They are the only hard guards Bobbin has. Without them a worker can report a story as done with red tests, commit or rebase on its own, and a human can archive a change whose run is unfinished. The config and story validators from the last change now exist, so the hooks can be built on them. The conductor (`/bobbin:run`) will rely on the hooks, so they come first.

## What Changes

- **verify-gate** (`SubagentStop`). For a worker that ends with `RESULT: done`, the gate finds the story from the `STORY: <id>` line and selects components from the files the worker changed in `.bobbin/worktrees/<id>`. It runs their `story` steps there (fix stories run `component` steps) and applies the zero-test guard. It blocks the worker with the failing step and the tail of its output. Failed checks are counted per `agent_id` in `.bobbin/gate/`, and the worker is told to finish with `RESULT: failed` when the budget is used.
- **worker-guard** (`PreToolUse` on `Bash`). For workers only, it blocks git commands that write history or move branches. It also finds them behind `-C <dir>`, `cd <dir> &&`, `;`, `|`, `bash -c "..."`, `$(...)` and common wrappers (`env`, `xargs`, `command`). Read-only git and `git checkout -- <paths>` stay allowed.
- **archive-gate** (`UserPromptSubmit`). It reads `/openspec-archive-change <id>` and `/opsx:archive <id>` prompts and blocks the archive while a story of the change is unticked, a story worktree exists, or `bobbin/<id>` is not merged into the current branch. Git and file errors block too.
- **Shared step runner** (`plugin/lib/steps.js`) and **git helpers** (`plugin/lib/git.js`). They pick the platform command (`windows`/`macos` overrides), fill in `{id}`/`{id_safe}`, run argument arrays without a shell, enforce `timeout_minutes` by killing the whole process tree, run `.cmd`/`.bat` on Windows safely, list a worktree's changed files and find the main checkout. The conductor will reuse them for tiers 2 and 3.
- **hooks.json** gives `verify-gate` a time limit long enough for story steps.
- **bobbin-worker** gets its real contract: work only in the given worktree with absolute paths, never write git, run the story steps, and end with `STORY:` / `RESULT:` / `REASON:`. Dispatch and retries stay with the conductor change. The prompt is needed here so the hooks can be checked end to end with a headless run.
- The README states the guard's limits (the worker-guard spec requires this) and updates the status. `docs/design.md` records the decisions below.

**Out of scope.** The conductor, the tier 2 and tier 3 runs, and the planning step are left to later changes. Catching archives that do not start from a typed prompt is also left out: a model calling the archive skill itself, or `openspec archive` run directly. It is listed as a known limit.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `verify-gate`: says which `bobbin.yaml` the gate reads (the main checkout's, so a worker cannot loosen its own gate) and how changed files are found. A story whose components have no story steps and no `tests` globs passes without checks, and a story with no changed files is blocked. The zero-test guard also accepts `{id_safe}`. The budget is cleared after a pass, and the gate allows the finish after its final instruction.
- `worker-guard`: the blocked list gains `pull`, `cherry-pick`, `revert`, `am`, `update-ref`, `stash` and destructive `branch` flags. `checkout` is allowed only to restore paths (`-- <paths>`). Detection covers nested shells, command substitution and wrappers.
- `archive-gate`: a change counts as run by Bobbin when its `tasks.md` has `Story:` or `Paths:` lines or its epic branch exists. A single-story change has no `Story:` line, so the old rule would miss it. An archive prompt without a change name is checked against every active change. The message for an unmerged epic branch covers squash merges.

## Impact

- Code: `plugin/hooks/verify-gate.js`, `worker-guard.js` and `archive-gate.js` (now thin scripts), new `plugin/lib/steps.js`, `git.js`, `gate.js`, `git-command.js`, `archive.js`, `plugin/hooks/hooks.json` (timeout) and `plugin/agents/bobbin-worker.md`.
- Tests: new `test/lib/*.test.js` per module, new end-to-end hook tests in `test/packaging/`, and pass-through samples in `test/packaging/hooks.test.js`.
- Docs: `README.md` and `docs/design.md` §7 and §9.
- No new dependencies. Hook scripts keep using only Node's standard library and the vendored js-yaml.
- Bootstrap note: `/bobbin:run` is still a placeholder, so this change is applied with `/openspec-apply-change`. Its `tasks.md` still uses the story format.
