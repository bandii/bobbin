# Tasks

## 1. Step runner and git helpers
Story: runner
Paths: plugin/lib/git.js, plugin/lib/steps.js, test/lib/git.test.js, test/lib/steps.test.js, test/packaging/hooks.test.js
Acceptance: a step with a `windows` override, `{id_safe}` and a 1-minute timeout runs the right command on each platform and is stopped with its child processes when it overruns

- [ ] 1.1 Implement `plugin/lib/git.js` per design.md: `git(args, cwd)` via `execFileSync` (no shell, stderr in the thrown error), `mainCheckout(cwd)` from `--git-common-dir`, `changedFiles(worktree)` from `git status --porcelain=v1 -z --untracked-files=all` (renames give the new path, ignored files excluded), `branchExists`, `isMerged` (exit 1 of `merge-base --is-ancestor` means false); verify with `test/lib/git.test.js` (tests named `@hooks.runner ...`) in a temp repo with a linked worktree: `mainCheckout` gives the same path from the main checkout and from the worktree, `changedFiles` lists a modified, a new untracked and a renamed file and skips a `.gitignore`d one, `isMerged` is true after a merge and false before
- [ ] 1.2 Implement `plugin/lib/steps.js`: `selectComponents(config, files)` in config order, `resolveCmd(step, platform)` with `windows`/`macos` overrides, `substitute(args, id)` for `{id}` and `{id_safe}`, and `runStep(step, { cwd, id, platform })` returning `{ name, ok, code, timedOut, tail }` (combined output, last 60 lines and at most 4 KB, `ENOENT` as "command not found: <cmd>"); verify with `test/lib/steps.test.js` using `process.execPath -e` steps: exit 0 passes, exit 3 fails with its tail, a missing program fails with the message, `add-upload.parser` gives `add_upload_parser`, and a file under `src/` selects only the component that owns it
- [ ] 1.3 Add timeouts that kill the process tree (POSIX `detached` + `process.kill(-pid)`, Windows `taskkill /T /F`) and the Windows `.cmd`/`.bat` path through `cmd.exe /d /s /c` with quoted arguments, rejecting `%` and `!`; verify with tests that a step whose child spawns a sleeping grandchild is stopped at a 0.05-minute timeout with `timedOut: true` and the grandchild gone, and (on win32 only, skipped elsewhere) that a temp `echo-args.cmd` receives `a b`, `x"y` and `&` intact
- [ ] 1.4 Change `test/packaging/hooks.test.js` samples to pass-through inputs (verify-gate without `agent_type`, worker-guard `git status` from a worker, archive-gate prompt `hello`), keeping the "no node_modules, exit 0, empty stderr" check; verify `node --test test/packaging/hooks.test.js` passes

## 2. Worker contract
Story: worker
Paths: plugin/agents/bobbin-worker.md, test/packaging/worker.test.js

- [ ] 2.1 Replace the placeholder in `plugin/agents/bobbin-worker.md` with the worker contract from design.md (tools `Read, Edit, Write, Glob, Grep, Bash`; absolute worktree path and `cd <worktree> && ...` in one call; stay in allowed paths; tag tests with the story ID; run story steps; never run git writes; end with `STORY:`, `RESULT: done|blocked|failed`, `REASON:`; when blocked by the gate, fix and finish again); verify with `test/packaging/worker.test.js` (`@hooks.worker`) that the frontmatter names `bobbin-worker`, has no `model` line, lists the six tools, and the body contains `STORY:`, `RESULT:` and the three result values, and that `claude plugin validate plugin` reports no errors

## 3. verify-gate
Story: verify-gate
Paths: plugin/lib/gate.js, plugin/hooks/verify-gate.js, plugin/hooks/hooks.json, test/lib/gate.test.js, test/packaging/verify-gate.test.js, docs/design.md
Depends: runner, worker
Acceptance: in a temp repo, a worker stop with failing story tests is blocked with the step name and output, and passes once a tagged test makes them green

- [ ] 3.1 Implement `parseResult(message)` and the budget counter (`.bobbin/gate/<agent_id>.json` via `ensureBobbinDir` in the main checkout, `{ failures, exhausted, story, last }`) in `plugin/lib/gate.js`; verify with `test/lib/gate.test.js` (`@hooks.verify-gate ...`): last `STORY:`/`RESULT:` lines win, lowercase `result: done` is read, a missing `STORY:` is reported, and the counter increments, marks `exhausted` at the budget and is deleted by `clearCounter`
- [ ] 3.2 Implement `decide(input, deps)` following the gate flow in design.md (not a worker → allow; blocked/failed → allow; exhausted → allow; missing worktree, invalid main-checkout `bobbin.yaml`, no changed files → block; component vs story tier for `.fix-<n>` IDs; no steps and no `tests` globs → allow; first failing step → block with name and tail; zero-test guard on `{id}` or `{id_safe}` in changed `tests` files up to 1 MB; final instruction at the budget); verify with unit tests using injected stubs for every spec scenario in the verify-gate delta and main spec, including "Worker edits bobbin.yaml", "pytest-style tag", "Fix story", "Docs-only story", "Nothing changed" and "Pass after failures"
- [ ] 3.3 Make `plugin/hooks/verify-gate.js` a thin script (read input, `decide`, exit 2 with the reason on stderr or exit 0; any thrown error blocks with its message) and add `"timeout": 3600` to its entry in `hooks.json`; verify with `test/packaging/verify-gate.test.js`, which spawns the script against a temp repo with a `bobbin.yaml` whose story step is a `node -e` check and a real `git worktree add` worktree: red step blocks with exit 2 and the step name, a third failure gives the `RESULT: failed` instruction, the next stop passes, a green step with a tagged test exits 0 and removes the counter, and `hooks.test.js` still passes
- [ ] 3.4 Document the gate in `docs/design.md` §9 (config from the main checkout, changed files from the worktree status, docs-only stories pass, `{id_safe}` accepted, counter cleared on pass, `fix-<n>` keys reserved for fix stories) and §7 (3600 s hook limit); verify each statement matches a test name in 3.2 or 3.3

## 4. worker-guard
Story: worker-guard
Paths: plugin/lib/git-command.js, plugin/hooks/worker-guard.js, test/lib/git-command.test.js, test/packaging/worker-guard.test.js, README.md
Acceptance: `cd <wt> && git add -A && git commit -m x` and `bash -c "git push"` from a worker are blocked; `git status`, `git checkout -- a.js` and `grep "git commit" f` are allowed

- [ ] 4.1 Implement `findBlockedGit(command)` in `plugin/lib/git-command.js` per design.md (quotes, `$(...)`, backticks, heredoc bodies skipped, segment separators, assignments and wrappers, `bash/sh/zsh -c` and `cmd /c` re-parsed, git global options skipped, the blocked list, `checkout` allowed only with `--`, `branch` blocked only with delete/move/copy/force flags); verify with `test/lib/git-command.test.js` (`@hooks.worker-guard ...`) covering every scenario in the worker-guard delta and main spec plus `env GIT_X=1 git commit`, `xargs git tag`, `echo $(git rev-parse HEAD)` allowed, `git.exe -C C:/x push` blocked, and a `cat <<EOF` heredoc containing `git commit` allowed
- [ ] 4.2 Make `plugin/hooks/worker-guard.js` a thin script: main session or non-Bash input → exit 0; worker with a blocked command → exit 2 with "Workers do not run `git <sub>`; the conductor commits, merges and switches branches. Edit files only." (plus the `git restore` hint for checkout/switch); any exception → exit 0; verify with `test/packaging/worker-guard.test.js` spawning the script for a worker commit (exit 2, reason on stderr), the same command from the main session (exit 0) and `git status` from a worker (exit 0)
- [ ] 4.3 State in `README.md` that the hooks are guards, not a security boundary: worker-guard matches command text and cannot stop git run through another program, and the boundary is the user's own account and the conductor's diff check; verify the README section exists and names `worker-guard`

## 5. archive-gate
Story: archive-gate
Paths: plugin/lib/archive.js, plugin/hooks/archive-gate.js, test/lib/archive.test.js, test/packaging/archive-gate.test.js, README.md, docs/design.md
Depends: runner
Acceptance: in a temp repo, `/openspec-archive-change demo` is blocked while `bobbin/demo` is unmerged and passes after the merge with every story ticked

- [ ] 5.1 Implement `parseArchivePrompt(prompt)` and `checkArchive(repo, change)` in `plugin/lib/archive.js` per design.md (managed = `Story:`/`Paths:` lines or `bobbin/<id>` exists; unticked stories by ID; existing `.bobbin/worktrees/<id>` in the main checkout; unmerged epic branch with the merge-or-delete hint; no change name → every folder in `openspec/changes/` except `archive`); verify with `test/lib/archive.test.js` (`@hooks.archive-gate ...`) in temp repos covering every scenario in the archive-gate delta and main spec, plus `/opsx:archive demo`, an ordinary prompt returning `null`, and a missing `tasks.md` reported as an error
- [ ] 5.2 Make `plugin/hooks/archive-gate.js` a thin script: non-archive prompt → exit 0 without running git; problems → exit 2 with one message listing them; any thrown error → exit 2 with the error; verify with `test/packaging/archive-gate.test.js` spawning the script for a blocked change (exit 2, story named), a finished one (exit 0), an unmanaged one (exit 0) and a `cwd` that is not a git repository with an archive prompt (exit 2, error shown)
- [ ] 5.3 Add to `README.md` that archive-gate checks only archive prompts the user types, and record the entry-point limit and the squash-merge hint in `docs/design.md` §7; verify both sections exist and match the "Declared entry-point limit" requirement

## 6. Integration check
Story: integration
Paths: test/lib/**, test/packaging/**, README.md
Depends: verify-gate, worker-guard, archive-gate

- [ ] 6.1 Run `node --test` from the repo root with no `node_modules`; verify every test passes, including `test/packaging/inventory.test.js` with the new `plugin/lib/` files, and update the README status line to say the three hooks are implemented while the commands and skills are still placeholders
- [ ] 6.2 Make a stable copy of `plugin/` outside the repo and a scratch git repo with a `bobbin.yaml` (one component, story step `node --test --test-name-pattern @{id} test/*.test.js`) and a worktree `.bobbin/worktrees/demo` from `git worktree add`; run `claude -p --plugin-dir <copy>` asking it to start `bobbin:bobbin-worker` for story `demo` in that worktree, to add a failing tagged test first and then fix it; verify from the transcript under `~/.claude/projects/` that the gate blocked at least once with the step name, that `git commit` attempted by the worker was blocked by worker-guard, and that the final result is `RESULT: done`
- [ ] 6.3 In the same scratch repo, create a change `demo` with an unticked story and branch `bobbin/demo` with an extra commit, then run `claude -p --plugin-dir <copy> "/openspec-archive-change demo"`; verify the prompt is blocked with the merge message and that no `openspec/changes/archive/` entry appears, then merge, tick and rerun and verify the archive proceeds
- [ ] 6.4 In the scratch repo, add a story step `node -e "setTimeout(()=>{},90000)"` and repeat 6.2's finish; verify the gate is not cancelled before the step ends (the open question in design.md), and record the observed hook timeout behavior in the README develop notes if it differs from the 3600 s setting
