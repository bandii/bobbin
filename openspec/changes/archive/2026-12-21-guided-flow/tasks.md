# Tasks

## 1. Go script
Story: script
Paths: plugin/lib/go.js, plugin/scripts/go.js, test/lib/go.test.js, test/packaging/go-script.test.js
Acceptance: `node plugin/scripts/go.js [<change>]` prints one JSON line with the next step of a change as in design decision 3, changes no file, and exits 0, or 2 on bad arguments

- [x] 1.1 Create `plugin/lib/go.js` with `nextStep(cwd, change)` and `listChanges(cwd)` (design decisions 2 and 3). Reuse `checkChange`, `parseStories`, `checkArchive`, `activeChanges` and the helpers of `plugin/lib/git.js`; do not copy their logic. Return `found` (`active`, `archived` with `archivedAs`, or `unknown`), `step`, `epic: { exists, merged }`, and per step `errors`, `uncommitted`, `resume` or `problems`. For steps `propose` and `archive`, add `skills: { propose, archive }` (design decision 4); take the home folder as an option so tests can set it.

  Verify with tests in `test/lib/go.test.js`, named `@guided-flow.script ...`, in temp git repos built like `test/lib/archive.test.js`. Cover every row of the table in design decision 3, plus: an untracked new change folder gives `commit`; an epic branch with all tasks ticked and the checkout unticked gives `review`; an unmerged epic branch with the checkout also ticked (a squash merge) gives `archive-blocked`; a ticked change without `Paths:` lines gives `stories`; a leftover `.bobbin/worktrees/<change>.x` gives `archive-blocked`; an archived folder `2026-01-01-<change>` gives `found: archived`; `skills.propose` is false when no `openspec-propose/SKILL.md` exists in the checked folders.
- [x] 1.2 Create `plugin/scripts/go.js`: `node go.js` lists the active changes with their steps, and `node go.js <change>` prints the result of one change. It prints one JSON line. Exit 0 for a result, including `unknown` and `archived`. Exit 2 with `{ ok: false, error }` for a bad change name, an unknown option, extra arguments or no git repository.

  Verify with tests in `test/packaging/go-script.test.js`, named `@guided-flow.script ...`, that start the script with `process.execPath` in a temp repo: one JSON line on stdout; `git status --porcelain` is the same before and after; two active changes are both listed; `../x` and `--foo` exit 2.

## 2. Go command
Story: command
Depends: script
Paths: plugin/commands/go.md, test/packaging/go.test.js, test/packaging/inventory.test.js
Acceptance: `/bobbin:go` exists, resolves its argument and acts on each step of the go script as in design decisions 2 and 5, and never commits or merges

- [x] 2.1 Create `plugin/commands/go.md` with frontmatter `description` and `argument-hint: [change | file | text]`. In the body:
  - resolve the argument in the order of design decision 2, and pass only a valid change name to `node "${CLAUDE_PLUGIN_ROOT}/scripts/go.js"`;
  - act on each `step` as in the table of design decision 5, calling the skills `openspec-propose`, `bobbin:planning`, `bobbin:conductor` and `openspec-archive-change` with the `Skill` tool;
  - stop with the skill name and the installer hint when `skills` shows a needed skill is missing;
  - forbid git write commands and edits to `tasks.md`, naming the commands without the `git ` prefix as the conductor skill does ("no `commit`, `merge`, `push` or `worktree`");
  - add the headless rule: when `AskUserQuestion` is not available or returns no answer, write a summary of the state and the next step, and end.

  Verify with tests in `test/packaging/go.test.js`, named `@guided-flow.command ...`, that read the file: the frontmatter has a real `description` and the `argument-hint`; the body names `scripts/go.js`, the four skill names, every step name of design decision 3, `report.js`, `--save` and `AskUserQuestion`; the body contains no `git commit`, `git merge`, `git push` or `git worktree` command line.
- [x] 2.2 In `test/packaging/inventory.test.js`, add `commands/go.md` and `scripts/go.js` to the required parts.

  Verify: add `@guided-flow.command` to the name of the test `every inventory part is present`, and `node --test --test-name-pattern "@guided-flow.command" test/packaging/*.test.js` passes.

## 3. Design document
Story: docs
Paths: docs/design.md
Acceptance: `docs/design.md` names the go script in §7 and §8.2 and describes the order of the steps

- [x] 3.1 In `docs/design.md` §7, add the go script to the `/bobbin:go` row ("Command; script `plugin/scripts/go.js`"). In §8.2, add one paragraph after the table: the go script reads the state and prints the next step, the story check comes before the commit step, "all done" is read from the epic branch's `tasks.md`, and the archive check is the one of `archive-gate`.

  Verify: `grep -n "scripts/go.js" docs/design.md` finds §7 and §8.2.
