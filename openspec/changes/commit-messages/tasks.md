# Tasks

## 1. Message and trailer in the epic script
Story: script
Paths: plugin/scripts/epic.js, plugin/lib/epic-merge.js, plugin/lib/git.js, test/lib/epic-merge.test.js, test/lib/git.test.js, test/packaging/epic.test.js
Acceptance: `epic.js integrate <id> --change <c> --message <text>` commits that text with one `Story: <id>` trailer; without `--message` the subject is `feat(<c>): <title>`; all existing tests pass after their expected subjects are updated

- [ ] 1.1 In `plugin/scripts/epic.js`, accept `--message <text>` for `integrate` and `commit-plan` only. A blank text is a bad argument (exit 2, nothing changed). Update the usage lines and the header comment ("Takes change and story IDs, and a commit message").

  Verify with tests in `test/packaging/epic.test.js`, named `@commit-messages.script ...`: `--message` on `merge` exits 2; `--message "  "` on `integrate` exits 2 and the epic tip is unchanged.
- [ ] 1.2 In `plugin/lib/epic-merge.js`, give `integrate` and `commitPlan` an optional message. For a story, drop every line that starts with `Story:`, then run `git commit -q -m <message> --trailer "Story: <id>"`. Without a message, use `feat(<change>): <title>`, `fix(<change>): <title>` for a fix story, and `docs(<change>): edit plan` for a plan edit (design decisions 3 and 6).

  Verify with tests in `test/lib/epic-merge.test.js`, named `@commit-messages.script ...`, covering the spec scenarios "Message without the trailer", "Message with its own trailers", "Wrong trailer in the message", "Integrate without a message" and "Commit-plan without a message". Rename the existing tests whose expected subject changes (for example `demo: edit plan`) to carry `@commit-messages.script` too.
- [ ] 1.3 In `plugin/lib/git.js`, put git's stdout after its stderr in the error message when the command fails, so a `commit-msg` hook that prints to stdout reaches the conductor.

  Verify with a test in `test/lib/git.test.js`, named `@commit-messages.script ...`: in a temp repo with a Node `commit-msg` hook that prints "subject-case" to stdout and exits 1, `integrate` stops at stage `commit` and its `message` contains "subject-case"; the worktree still holds the story's changes.

## 2. Conductor writes the message
Story: conductor
Depends: script
Paths: plugin/skills/conductor/SKILL.md, test/packaging/conductor.test.js, docs/design.md
Acceptance: the conductor skill says where the commit rules come from, gives the Conventional Commits fallback, passes `--message` to `integrate` and `commit-plan`, and handles a rejected message without counting an attempt

- [ ] 2.1 In `plugin/skills/conductor/SKILL.md`:
  - add a short "Commit messages" section: follow the commit rules in the loaded instructions (`CLAUDE.md`, imports, `.claude/rules`); at the start of a run read root `AGENTS.md` once if it exists and was not loaded; `CLAUDE.md` wins on a conflict; otherwise write `<type>(<change>): <summary>` with the types from the commit-messages spec;
  - show how to pass a multi-line message as one argument with the Bash tool (quoted heredoc) and the PowerShell tool (single-quoted here-string);
  - add `--message` to the `integrate` and `commit-plan` lines and to steps 4 and 7;
  - in step 4.1, a stage `commit` whose message comes from a `commit-msg` hook is not a failed attempt: rewrite the message and call `integrate` again; after a second rejection, hold the story and ask (step 7). Same for `commit-plan`.

  Verify with tests in `test/packaging/conductor.test.js`, named `@commit-messages.conductor ...`: the body contains `--message`, `Conventional Commits`, `AGENTS.md` and `commit-msg`, and still contains no git write command.
- [ ] 2.2 In `docs/design.md` §10, replace the fixed message `<change>: <story title>` with the new rule: the conductor writes the message from the repository's rules or Conventional Commits, the script adds the trailer, and a rejected message is rewritten once.

  Verify: `grep -n "Conventional Commits" docs/design.md` finds §10, and `grep -n "<change>: <story title>" docs/design.md` finds nothing.

## 3. Real-run check
Story: real-run
Depends: conductor
Paths: docs/design.md

- [ ] 3.1 Run a two-story change in two scratch repositories with headless `claude -p "/bobbin:run demo"` and `--plugin-dir` pointing at a stable copy of the plugin:
  - repo A has no `CLAUDE.md` and no `AGENTS.md`;
  - repo B has a `CLAUDE.md` rule "Start each commit subject with `DEMO-1: `" and a Node `commit-msg` hook that rejects subjects longer than 50 characters.

  Verify: in A, `git log --format=%s bobbin/demo` shows `<type>(demo): ...` subjects; in B, every subject starts with `DEMO-1: ` and is at most 50 characters; in both, each story commit has one `Story:` trailer and `/bobbin:report demo` counts both stories as done.
- [ ] 3.2 Write the findings in `docs/design.md` §18: the messages seen, whether the hook rejected a message, and how the conductor recovered.

  Verify: `grep -n "commit-messages" docs/design.md` finds the §18 entry.
