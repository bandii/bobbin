# Design

## Context

The three hook scripts in `plugin/hooks/` call `readHookInput()` and exit 0. The libraries they will use already exist:
- `input.js`: `parseHookInput`, `isWorker` (`agent_type === "bobbin:bobbin-worker"`); paths in the input are normalized.
- `paths.js`: `normalizePath` and `samePath`.
- `config.js` and `validate-config.js`: `loadConfig`, `validateConfig(data, { trackedFiles: null })` (skips the slow ownership check) and `checkConfig`.
- `stories.js`: `parseStories`, which gives `key`, `id`, `paths` and `tasks[].done` per group.
- `glob.js`: `matchGlob`.
- `bobbin-dir.js`: `ensureBobbinDir`.

Findings from the spike (docs/design.md §18) that this design depends on:
- `SubagentStop` and `PreToolUse` block with exit code 2 and the reason on stderr.
- `last_assistant_message` carries the worker's result block.
- `stop_hook_active` is `true` on the retry stop.
- The hook's `cwd` is the main session's directory, not the worktree.
- Hook paths use backslashes on Windows.

Requirements are in the three delta specs; motivation is in proposal.md.

## Goals / Non-Goals

**Goals:**
- Hook scripts stay thin: read the input, call one library function, then print and exit. Every decision lives in a module under `plugin/lib/` that can be tested without spawning Claude Code.
- One step runner, written so the conductor's tier 2 and tier 3 can reuse it unchanged.
- Never crash open. An unexpected exception in `verify-gate` or `archive-gate` blocks with the error message. `worker-guard` fails open, because it only guards and a bug there would stop every worker command.

**Non-Goals:**
- Conductor behavior: dispatch, retries, merges, and reading the gate's count files. That is the conductor change; the gate only leaves the files where the spec says.
- Blocking archives the model starts itself (skill call or `openspec archive`). A `PreToolUse` check on the archive command would cover it. It is left out to keep the change small and is documented as a limit.
- Parsing shell exactly. `worker-guard` is a best-effort command-text guard (worker-guard spec, "Declared limits").

## Decisions

**Block protocol.** All three hooks block with exit code 2 and a plain-language reason on stderr, and allow with exit 0 and no output. Exit 2 is the form the spike confirmed for `SubagentStop` and `PreToolUse`, and Claude Code documents it for `UserPromptSubmit`. Alternative: JSON `decision: "block"` on stdout. Rejected: a second protocol to test, and nothing gained.

**Module split.**
- `lib/git.js`: `git(args, cwd)` via `execFileSync` with no shell, returning stdout or throwing an error that carries stderr. `mainCheckout(cwd)` returns the parent of `git rev-parse --path-format=absolute --git-common-dir`, which is right whether the session runs in the main checkout or in a linked worktree. `changedFiles(worktree)` reads `git status --porcelain=v1 -z --untracked-files=all` and returns `/` paths relative to the worktree, with the new side of renames. `branchExists(name)` and `isMerged(branch, into)` use `rev-parse --verify --quiet` and `merge-base --is-ancestor`, reading its exit code 1 as "no".
- `lib/steps.js`: `selectComponents(config, files)` returns the components whose `paths` match any changed file, in config order. `resolveCmd(step, platform)` picks the `windows` or `macos` override. `substitute(args, id)` fills `{id}` and `{id_safe}`; `{id_safe}` replaces every non-alphanumeric character with `_`. `runStep(step, { cwd, id, platform })` returns `{ name, ok, code, timedOut, tail }`.
- `lib/gate.js`: `parseResult(message)` reads `STORY:`, `RESULT:` and `REASON:` lines, case-insensitive, taking the last occurrence. `decide(input, deps)` returns `{ allow }` or `{ block, reason }`. Its I/O (git, config, runner, counter files) is injected so tests can stub it. The budget counter helpers live here too.
- `lib/git-command.js`: `findBlockedGit(command)` returns `null` or `{ subcommand, segment }`.
- `lib/archive.js`: `parseArchivePrompt(prompt)` returns `{ change | null }` or `null`. `checkArchive(repo, change)` returns a list of problems.

**Running a step.** `spawn(cmd[0], cmd.slice(1), { cwd, shell: false })` collects stdout and stderr together, and the last 60 lines (at most 4 KB) form the `tail`. On POSIX the child gets `detached: true`, so a timeout can kill the whole group with `process.kill(-pid, "SIGKILL")`. On Windows a timeout runs `taskkill /pid <pid> /T /F`, because `npm` starts a `node` grandchild that a plain kill leaves running. A missing program (`ENOENT`) is a failed step with the reason "command not found: <cmd[0]>".

**`.cmd` and `.bat` on Windows.** Node refuses to spawn `.cmd`/`.bat` without a shell since the 2024 security fix (`EINVAL`), and `bobbin.yaml` examples use `npm.cmd`. On win32, when `cmd[0]` ends in `.cmd` or `.bat`, the runner starts `cmd.exe /d /s /c "<line>"` with `windowsVerbatimArguments: true`. Each argument in the line is wrapped in double quotes, and embedded `"` is doubled. Arguments containing `%` or `!` are rejected with a clear error, because cmd expands them even inside quotes. Alternatives: `shell: true` for everything breaks the "argument arrays, no shell" rule. Requiring `node <path-to-npm-cli.js>` in configs is hostile to users. Not supporting `.cmd` breaks the documented example.

**Gate flow.** In order:
1. Not a worker: allow.
2. Parse the result block. A missing `STORY:` line, or a `RESULT:` other than `done`, `blocked` or `failed`, blocks with the format instruction and counts toward the budget. `blocked` and `failed` are allowed.
3. Find the main checkout from `cwd` and read the counter. If it is already marked used up, allow (spec: allow the finish after the final instruction).
4. The worktree is `<main>/.bobbin/worktrees/<id>`. If it is missing, block.
5. Load the main checkout's `bobbin.yaml` with `loadConfig` plus `validateConfig(..., { trackedFiles: null })`. If it is invalid, block with the first errors.
6. List changed files. If there are none, block (spec: "Nothing changed").
7. Select components. The tier is `component` for fix stories (`/\.fix-\d+$/` on the ID) and `story` otherwise. Collect each selected component's steps for that tier.
8. If no selected component has steps for the tier or `tests` globs, allow (docs-only stories).
9. Run the steps in order and stop at the first failure.
10. If all steps pass and this is not a fix story, run the zero-test guard: some changed file matches a selected component's `tests` glob and its content contains `id` or `id_safe`. Files are read as UTF-8, up to 1 MB each.
11. On a pass, delete the counter and allow. On a failure, increment the counter. Below the budget, block with the reason. At the budget, block with "finish with `RESULT: failed`, last failing step: …" and mark the counter `exhausted: true`.

The counter file is `{ "failures": n, "exhausted": bool, "story": id, "last": reason }`. Writes go through `ensureBobbinDir(main, "gate")`. A different `agent_id` per worker attempt keeps retries separate.

**Which `bobbin.yaml`.** The main checkout's. It is the file the conductor validated at the start of the run, and a worker can edit the copy in its worktree. Alternative: the worktree's copy, which matches the epic tip exactly. Rejected: a worker could delete its own story steps.

**Changed files.** Workers never commit, so the story's changes are the worktree's uncommitted changes plus untracked, non-ignored files against `HEAD` (the epic tip the story branched from). This needs no knowledge of the epic branch name or the change name.

**Guard parsing (`git-command.js`).**
1. A small tokenizer handles `'…'`, `"…"` (with backslash escapes), `$(…)` and backticks, and splits segments on `&&`, `||`, `;`, `|`, `&` and newlines outside quotes. `$(…)` and backtick bodies are parsed again as commands. Heredoc bodies are skipped from `<<WORD` to the line `WORD`, so file text written by `cat <<EOF` is not read as commands.
2. In each segment it skips leading `VAR=value` assignments and the wrappers `env` (and its `-i`/`-u x` options), `command`, `exec`, `time`, `nohup`, `sudo` and `xargs` (with its options).
3. If the command word is `bash`, `sh`, `zsh` or `cmd` with `-c`/`/c`, the string argument is parsed again.
4. If the command word's basename is `git` or `git.exe`, it skips the global options `-C <x>`, `-c <x>`, `--git-dir=…`, `--work-tree=…`, `--no-pager`, `-P` and `--bare`, then checks the subcommand against the spec list. `checkout` is allowed only when a `--` argument comes after the options. `branch` is blocked with any of `-d -D -m -M -c -C -f --delete --move --copy --force`.

Git appearing anywhere else (an `echo` or `grep` argument) is not a command and passes. The guard catches any exception and allows. It covers the common forms, not every shell.

**Archive gate.**
- Prompt recognition: the trimmed prompt starts with `/openspec-archive-change`, `/opsx:archive` or `/opsx-archive`, followed by whitespace or the end. The next token, if it looks like a change name, is the change. Anything else passes untouched, and nothing slower than a regex runs for ordinary prompts.
- Checks, with `repo` = the git top level of `cwd`:
  - `tasks.md` exists and parses.
  - A change counts as managed if any group has `key` or `paths`, or `bobbin/<id>` exists.
  - Every story with an unticked box is listed by ID.
  - Every story ID with an existing `<main>/.bobbin/worktrees/<id>` is listed.
  - If the epic branch exists and is not an ancestor of `HEAD`, the gate says to merge it, or to delete it with `git branch -D bobbin/<id>` if it was squash-merged.
- No change name: run the check on each folder in `openspec/changes/` except `archive`.
- Any thrown error (git missing, unreadable file) blocks with the error text.

**Hook time limit.** `hooks.json` sets `"timeout": 3600` on `verify-gate`. Each step still stops at its own `timeout_minutes`. The hook limit only has to sit above the sum of a normal story's steps. The other two hooks keep the default.

**Worker prompt.** `bobbin-worker.md` gets the tools `Read, Edit, Write, Glob, Grep, Bash`. Its instructions:
- Work only inside the absolute worktree path it is given, and use `cd <worktree> && …` in one Bash call.
- Stay inside the allowed paths, and tag tests with the story ID as the test-tagging note says.
- Run the story steps, and never run git commands that write.
- Finish with `STORY: <id>`, `RESULT: done|blocked|failed` and `REASON: …`.
- When the gate blocks, fix the problem and finish again.

The model is set per call by the conductor, so the agent has no `model` line.

**Tests.** Each library has `test/lib/<module>.test.js` with `@hooks.<story>` tags. Hook scripts get end-to-end tests in `test/packaging/<hook>.test.js`: they spawn the script with JSON on stdin against a temp git repo that has a `bobbin.yaml` and worktrees made with `git worktree add`. Step commands in fixtures are `process.execPath` with `-e` scripts, so they run the same on all platforms. The existing `hooks.test.js` switches to inputs that pass straight through (main session, `git status`, an ordinary prompt), so it keeps testing "starts with no node_modules" without depending on gate logic.

## Risks / Trade-offs

- [If Claude Code cancels the gate at its hook time limit, the stop goes through unverified] → The limit is 3600 s, above any default step timeout. The conductor's tier 2 runs before every merge, so an unverified `done` never reaches the epic branch.
- [The guard can be bypassed through a script file, an alias or another language's `exec`] → This is documented. The conductor's diff and path check before merging is the real boundary, and workers do not get git write permissions from setup's rules.
- [Heuristic tokenizing gives false positives, for example a `git commit` line inside an unrecognized quoting form] → Workers are told not to run git writes at all, and a false block costs one retry with a clear reason.
- [The zero-test guard reads file contents, which is slow for huge generated test files] → It reads only changed files matching `tests` globs, capped at 1 MB each.
- [A story key of the form `fix-<n>` in `tasks.md` would be treated as a fix story] → Recorded in docs/design.md. The planning rule and a later validator check can reserve the form. The conductor change owns fix stories.
- [`/opsx-archive` and `/opsx:archive` may not exist in the tested OpenSpec version] → Recognizing names that are never typed costs nothing. The installed name (`/openspec-archive-change`) is the one covered by tests.
- [Squash-merged epic branches block archive until deleted] → The message says so and gives the command.

## Open Questions

- The default `timeout` for command hooks in the current Claude Code version. The explicit 3600 makes it irrelevant, but the headless check in the last story confirms that a 90-second step is not cut off.
