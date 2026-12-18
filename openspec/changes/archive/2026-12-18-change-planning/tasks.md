# Tasks

## 1. Stories script and kept-lines check
Story: check
Paths: plugin/lib/validate-stories.js, plugin/scripts/stories.js, test/lib/validate-stories.test.js, test/packaging/stories.test.js, test/packaging/inventory.test.js
Acceptance: `node plugin/scripts/stories.js check <change>` in a temp repo prints one JSON line with errors, stories, uncommitted files and the kept-lines result, and exits 0, 1 or 2; `snapshot` saves and removes the copy under `.bobbin/planning/<change>/`

- [x] 1.1 Add `compareTaskLines(beforeMd, afterMd)` to `plugin/lib/validate-stories.js` per design.md Decision 3:
  - a multiset of normalized lines;
  - blank lines, `#`/`##` headings and `Story`/`Paths`/`Depends`/`Acceptance` lines ignored;
  - checkboxes reduced to tick plus text, without bullet, indentation or task number;
  - other lines trimmed;
  - returns `{ ok, missing, added }` with `{ line, text }` entries.

  Verify with new tests in `test/lib/validate-stories.test.js` named `@change-planning.check ...`, one per scenario of the `change-planning` delta:
  - "Split and renumbered" passes;
  - "Task reworded" fails and lists the old line in `missing`;
  - "Tick changed" fails;
  - "Verify text dropped" fails.

  Also check that a duplicated task line dropped once fails (multiset), and that an added explanation line is listed in `added` while `ok` stays true.
- [x] 1.2 Create `plugin/scripts/stories.js` per design.md Decisions 1, 2 and 4:
  - `check <change>` and `snapshot <change> [--remove]`;
  - main checkout from `process.cwd()`;
  - `check` wraps `checkChange`, adds `config`, `stories` (id, key, heading, paths, depends, tasks, done), `uncommitted` (`changedFiles` under `openspec/changes/<change>/`) and `kept` (when `.bobbin/planning/<change>/tasks.md` exists);
  - one JSON line on stdout;
  - exit 0, 1 or 2 as in Decision 2;
  - `snapshot` keeps an existing copy (`existing: true`), and `--remove` succeeds when there is nothing to remove.

  Verify with `test/packaging/stories.test.js` (`@change-planning.check ...`). It spawns the script against a temp git repo with a committed change and a `bobbin.yaml` whose components own every tracked file, including `openspec/**` and root files with `tests: none` (`checkConfig` rejects unowned tracked files). Cases:
  - valid stories: exit 0, `kept: null`, `uncommitted: []`;
  - "Stories check result" (a group without `Paths`): exit 1, the error names the group, and no file changes (compare `git status` before and after);
  - "Uncommitted change folder reported" (an edited `tasks.md` is listed);
  - an invalid `bobbin.yaml`: exit 1 with `config: "invalid"`;
  - an unknown change and a missing `tasks.md`: exit 2;
  - snapshot, then reword one task: `check` exits 1 with that line in `kept.missing`;
  - snapshot twice after an edit: the second call reports `existing: true`, and the copy still holds the original text;
  - `snapshot --remove`: the copy is gone, `check` reports `kept: null`, and a second `--remove` exits 0;
  - an unknown subcommand: exit 2.
- [x] 1.3 Add `scripts/stories.js` to the required parts in `test/packaging/inventory.test.js`. Verify with `node --test test/packaging/inventory.test.js`: it passes, and the existing built-ins-only check covers the new script.

## 2. Planning skill
Story: skill
Paths: plugin/skills/planning/SKILL.md, docs/design.md
Depends: check
Acceptance: in a scratch repo, a headless `claude -p` run that asks for the planning step turns a three-group `tasks.md` without story lines into stories that pass `stories.js check`. Only `tasks.md` changes, nothing is committed, and no copy is left under `.bobbin/planning/`

- [x] 2.1 Replace the placeholder `plugin/skills/planning/SKILL.md` with the procedure in design.md Decision 5:
  - frontmatter `name: planning`, and a description that names `/bobbin:run`, `/bobbin:go` and the user asking to plan or fix a change's stories;
  - the steps check, offer, snapshot, read, rewrite, new-component proposal, recheck (at most three rounds, with `path-outside-components` for a proposed component treated as expected) and finish;
  - the copy rule from the `change-planning` delta: `snapshot --remove` only when `kept.ok` is true or the user declined; otherwise keep the copy and name the missing lines;
  - script calls through `${CLAUDE_PLUGIN_ROOT}/scripts/stories.js`.

  Verify that `claude plugin validate plugin` passes, and that `node --test test/packaging/inventory.test.js` still passes.
- [x] 2.2 Headless check (run with `/openspec-apply-change`, not inside a worker; design §18 records that auto mode refuses a nested `claude -p` from a worker). Set up:
  - a stable copy of `plugin/` outside the repo;
  - a scratch git repo with a `bobbin.yaml` holding components `core` (`core/**`), `api` (`api/**`), `openspec` (`openspec/**`, `tests: none`) and `repo` (`*`, `tests: none`), so that every tracked file has an owner;
  - a committed change `demo` whose `tasks.md` has three `##` groups and no story lines, where group 2 names files in both `core/` and `api/`.

  Run `claude -p "<prompt>" --plugin-dir <copy> --allowedTools Skill Read Glob Grep Edit Write "Bash(node:*)" "Bash(git:*)"`, with the prompt first, so that a denied permission is not mistaken for a skill failure. The prompt asks to plan the stories of `demo` and pre-accepts the offer. Then confirm:
  - `node <copy>/scripts/stories.js check demo` exits 0;
  - group 2 was split;
  - `git status --porcelain` lists only `openspec/changes/demo/tasks.md`;
  - `git log` has no new commit;
  - `.bobbin/planning/demo` does not exist;
  - the answer explains the split and asks for review and commit.

  If the transcript shows that `${CLAUDE_PLUGIN_ROOT}` was not expanded in the skill body, switch `SKILL.md` to the base-directory path from Decision 5 and run the check again. Record in `docs/design.md` §18 which path form worked, what the run showed, and the Claude Code version.
- [x] 2.3 Second headless run in the same setup. A task names `worker/**`, which no component owns; nothing under `worker/` is committed. Confirm:
  - `bobbin.yaml` is byte-identical afterwards;
  - the answer proposes a `worker` component;
  - `stories.js check demo` still exits 1 with `path-outside-components`;
  - `.bobbin/planning/demo` does not exist, because the kept-lines check passed.

  Add the outcome to the §18 notes from 2.2.

## 3. Docs
Story: docs
Paths: docs/design.md, README.md
Depends: check, skill

- [x] 3.1 Update `docs/design.md`:
  - §6: the stories script (`check` result fields, exit codes, `snapshot` and its copy under `.bobbin/planning/`), the kept-lines rule and what it ignores, and the skill's steps in brief;
  - §7: the planning row names the script;
  - §4.1: `.bobbin/planning/` among the scratch data;
  - §18: move the `${CLAUDE_PLUGIN_ROOT}` question out of "To confirm by test", because the notes from 2.2 answer it.

  Verify each statement in §6 against a test name from 1.x or a step in `SKILL.md`.
- [x] 3.2 Update the README status line: the planning skill and `plugin/scripts/stories.js` are implemented, and `/bobbin:run` and `/bobbin:go` are still placeholders. Verify that `node --test` passes from the repo root.
