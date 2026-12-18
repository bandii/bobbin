# Design

## Context

Motivation and scope: see proposal.md. What exists today:
- `plugin/lib/stories.js`: `parseStories(change, markdown)` returns the groups, each with:
  - `key`, `paths`, `depends`, `acceptance`;
  - checkbox `tasks` (`done`, `number`, `text`);
  - `unknownLines`;

  plus the checkboxes `outside` any group. It skips fenced code.
- `plugin/lib/validate-stories.js`: `checkChange(repoRoot, change)` validates `bobbin.yaml` first, then the stories. It returns `{ ok, errors, warnings, stories, config }`, and each problem is `{ code, message, where }`. A missing change or `tasks.md` comes back as a single error (`change-missing`, `tasks-missing`, `bad-change-name`).
- `plugin/lib/git.js`: `mainCheckout(cwd)` and `changedFiles(worktree)`. `changedFiles` lists porcelain status with renames and untracked files.
- `plugin/lib/bobbin-dir.js`: `ensureBobbinDir(root, ...sub)` creates `.bobbin/` with its self-ignoring `.gitignore`.
- `plugin/scripts/tier.js` sets the pattern for internal scripts:
  - one JSON line on stdout;
  - exit 0, 1 or 2;
  - thrown errors are printed as `{ ok: false, error }`;
  - the script reads from the main checkout.
- Design §18 (tiers, 2026-12-18): `${CLAUDE_PLUGIN_ROOT}` is expanded in a plugin **command** file. Whether a **skill** body gets it expanded has not been checked. When a skill loads, Claude Code shows its base directory.

## Goals / Non-Goals

**Goals:**
- Give the skill one script call per question: "are the stories valid, were the tasks kept, is the folder committed?"
- Make the kept-lines rule a mechanical check, not a promise in the prompt.
- The conductor change can reuse `stories.js check` unchanged for the start of a run.
- Test everything except the skill's judgment without Claude Code.

**Non-Goals:**
- Wiring the step into `/bobbin:run` or `/bobbin:go` (see proposal, out of scope).
- Changing the validator's rules or error codes.
- Writing `tasks.md` from scratch for a change that has none.
- Checking that the skill's splits are *good*. The validator checks the format; the human reviews the judgment in the diff.

## Decisions

### 1. One script, two subcommands
`plugin/scripts/stories.js`:
```
node stories.js check <change>
node stories.js snapshot <change> [--remove]
```
The conductor needs only `check`. The planning step also needs the snapshot.

Alternatives considered:
- **Separate `snapshot.js`.** A second file for ten lines.
- **`check` takes the snapshot on its first call.** That hides a write inside a read.

### 2. `check` result
```json
{ "ok": false, "change": "add-upload", "config": "ok",
  "errors": [{ "code": "missing-paths", "message": "...", "where": "..." }],
  "warnings": [],
  "stories": [{ "id": "add-upload.parser", "key": "parser", "heading": "2. Parser",
                "paths": ["src/Upload/**"], "depends": [], "tasks": 3, "done": 0 }],
  "uncommitted": ["openspec/changes/add-upload/tasks.md"],
  "kept": { "ok": true, "missing": [], "added": [] } }
```
- **`ok`.** The stories are valid and, when a snapshot exists, `kept.ok` is true.
- **`uncommitted`** does not affect `ok`. A planning edit is expected to be uncommitted. The conductor will refuse to start on a non-empty list, and that refusal belongs to the conductor.
- **`config`** is `"invalid"` when `bobbin.yaml` fails. The `errors` are then the config errors, and the skill stops and points to `bobbin.yaml` or `/bobbin:setup`. The planning step never edits `bobbin.yaml`.
- **`kept`** is `null` when there is no snapshot.
- **Exit codes:**
  - 0 when `ok`;
  - 1 for story, config or kept-lines problems;
  - 2 when the check cannot run: bad arguments, not inside a git repository, an unknown change, or no `tasks.md`. These come back as `{ ok: false, error }`, and `tier.js` does the same.
- **Repository root.** The script works in the main checkout of `process.cwd()` (`git.mainCheckout`), as `tier.js` does.
- **Uncommitted files.** They are `changedFiles(main)` filtered to the prefix `openspec/changes/<change>/`. `git.js` does not change.

### 3. Kept-lines comparison
Add `compareTaskLines(beforeMd, afterMd)` to `validate-stories.js`. It is pure and returns `{ ok, missing, added }`, where each entry is `{ line, text }` and `line` is the line number in its own file. Both files are reduced to a multiset of normalized lines:

| Line | Treatment |
|---|---|
| blank | ignored |
| `#` or `##` heading | ignored (groups get renamed, split and renumbered) |
| `Story:` / `Paths:` / `Depends:` / `Acceptance:` | ignored (these are what the planning step writes) |
| checkbox | `[x] <text>` or `[ ] <text>`, with the bullet character, indentation and task number removed |
| anything else, including `###` headings and fenced code | trimmed text |

- `missing` lists lines in the copy that are not in the new file. It makes `ok` false.
- `added` lists the reverse. It is reported but does not fail the check: the planning step may add a sentence explaining a split. The human sees it in the diff.

A multiset, not a set: two identical task lines must both survive.

The comparison is line-based rather than `parseStories`-based, so the indented `Verify with ...` text under a task is protected too. The parser does not capture that text, and losing it would weaken the worker's instructions without any validator error.

Alternatives considered:
- **Compare against `git show HEAD:tasks.md`.** This needs a committed `tasks.md`. The user chose the copy, so the step also works on a change that was never committed.
- **Compare only checkbox texts.** It misses dropped verify text.

### 4. Snapshot file
- The copy is `.bobbin/planning/<change>/tasks.md`, created through `ensureBobbinDir`.
- When a copy already exists, `snapshot` keeps it and reports `{ ok: true, existing: true }`. An interrupted planning step is then still compared with the original file, not with its own half-done edit.
- `--remove` deletes the copy and the empty `<change>` folder, and succeeds when there is nothing to delete.
- `snapshot` exits 2 when the change or its `tasks.md` is missing.

This is the only data a Bobbin script leaves between calls. The `plugin-packaging` delta states it as the one exception.

### 5. The skill's procedure
`SKILL.md` gives the steps in order. The script path is `${CLAUDE_PLUGIN_ROOT}/scripts/stories.js`. If the headless check shows that skills do not expand it, the path is `<skill base directory>/../../scripts/stories.js` instead.

1. **Check.** Run `check <change>`.
   - Exit 0, `kept` null: say the stories are valid and stop.
   - Exit 2: report the error and stop. If there is no `tasks.md`, say to finish the change's artifacts with OpenSpec first.
   - `config: "invalid"`: show the errors, point to `bobbin.yaml` or `/bobbin:setup`, and stop.
2. **Offer.** Show each problem's message and ask whether to fix `tasks.md`. If the user declines, run `snapshot --remove` (it clears a leftover copy), leave `tasks.md` unchanged, list the problems again, and stop.
3. **Snapshot.** Run `snapshot <change>`. If the result says `existing: true`, say that an earlier planning step was interrupted and its original copy is reused.
4. **Read.** Read `proposal.md`, the `specs/**` deltas, `design.md`, `tasks.md`, and `bobbin.yaml` (component `paths` and `depends_on`).
5. **Rewrite `tasks.md`.** Change no other file.
   - **Story lines.** Under each `##` heading write `Story: <key>` (kebab-case from the group title, unique, never `fix-<n>`) and `Paths:`, using the narrowest globs that cover the files the tasks name, each inside one component.
   - **Splits.** A group whose tasks touch several components, or several independent behaviors, becomes several groups. Move the task lines unchanged; renumbering them is allowed.
   - **Depends.** Add `Depends` only where a story needs another story's code or output, not because of order in the text. Stories whose paths overlap and that have no real dependency stay independent; the conductor already serializes overlapping stories.
   - **Order.** Put groups in dependency order, otherwise keep the original order.
   - **Acceptance.** Add an `Acceptance:` line only when a spec scenario states the story's outcome directly.
   - **Kept lines.** Never reword, drop or untick a task line or its indented text.
6. **New component.** A task may name files that no component owns, for example a new service folder. Then write the story's `Paths` as they should be, and propose a `bobbin.yaml` component in chat (name, `paths`, `tests`). Never edit `bobbin.yaml`. The check keeps failing with `path-outside-components` for those paths until the human adds the component.
7. **Recheck.** Run `check <change>` and fix what it reports, at most three rounds. `path-outside-components` for a component proposed in step 6 is expected and is not fixed.
8. **Finish.**
   - **Copy.** Run `snapshot --remove` only when `kept.ok` is true. Otherwise keep the copy: name the missing lines, say where the copy is, and say that `snapshot --remove` discards it.
   - **Remaining problems.** List the validator problems that are left, including the expected `path-outside-components`.
   - Explain each split and each `Depends` in one line.
   - Show `git diff -- openspec/changes/<change>/tasks.md` (for a file not yet tracked, show the file).
   - Ask the human to review and commit the change folder.
   - Never commit.

The skill's frontmatter description lets it start when `/bobbin:run` or `/bobbin:go` calls it, or when the user asks to plan or fix the stories of a change. That is a skill, not a plan command.

### 6. Verifying the skill
- **Script and comparison.** Unit tests and packaging tests, as for `tier.js`.
- **Skill.** The skill's behavior is the model's, so it is checked with a headless `claude -p --plugin-dir <stable copy>` run. The run uses a scratch git repo with a committed change whose `tasks.md` has three groups and no story lines, where one group touches two components. After the run:
  - `stories.js check` exits 0, and `kept.ok` was true before the copy was removed;
  - `git status` shows only `tasks.md` changed;
  - no new commit exists;
  - `.bobbin/planning/` is empty or gone.

  A second run uses a task that names a folder no component owns: `bobbin.yaml` stays unchanged, and the answer proposes a component. The prompt goes first, before `--allowedTools` (design §18).

  `checkConfig` rejects a tracked file that no component owns. Every fixture repo therefore has components that own `openspec/**` and the root files (`tests: none`), as Bobbin's own `bobbin.yaml` does. The folder no component owns is only named in a task, never committed.

## Risks / Trade-offs

- **The skill splits badly**, for example too fine, or with invented `Depends`. → The validator cannot judge this. The skill explains each split in chat, and the human reviews the diff before committing.
- **A stale copy.** A human edits `tasks.md` after an interrupted planning step, and the next run reuses the old copy and reports the human's edit as missing lines. → The skill names the missing lines. The human can run `snapshot --remove` and plan again.
- **Prose that refers to task numbers** ("see 2.1") goes stale after renumbering. → Allowed on purpose. Changing it would fail the kept-lines check, and the diff shows the renumbering.
- **Ignoring `Acceptance:` lines** means the planning step may rewrite an existing acceptance text unchecked. → It is a story line like `Paths`, which the step is meant to write. The diff shows it.
- **`${CLAUDE_PLUGIN_ROOT}` in skills is unverified.** → Decision 5 names the fallback. The headless check settles which one the skill uses.

## Open Questions

- Does Claude Code expand `${CLAUDE_PLUGIN_ROOT}` inside a skill body? This is settled during the headless check and recorded in design.md §18. Either answer fits Decision 5.
