# Design

## Context

See proposal.md for the reasons. The idea and its early options are in `docs/ideas/lessons-learned.md`.

What exists today:

- The conductor keeps attempts, failure notes and the human's answers only in the conversation (conductor skill, "State you keep"). A new session loses them.
- `.bobbin/epics/<change>` is the epic worktree, a full git checkout. `.bobbin/.gitignore` does not apply inside it, and `epic.js commit-plan` fails when files outside the change folder are dirty there.
- `epic.js start` checks that every tracked file belongs to a component (`unowned-file` in `plugin/lib/validate-config.js`). It treats only the change folder as dirty.
- `/bobbin:go` runs the cleanup step after the archive. The cleanup removes the epic worktree, branches and gate files.
- Setup checks one `tasks` rule by its first line (`storyRule`) and adds it with text edits. A test compares `STORY_RULES` with the first three `tasks` rules of this repository.

## Goals / Non-Goals

**Goals:**
- One path for every run: park first, then ask when a human is present.
- No lost suggestion when a session ends or a run is headless.
- Nothing parked after an archive through `/bobbin:go`.

**Non-Goals:**
- A review agent. It can replace the drafting step later, with the same parked file as its output.
- A search or index over lessons, and any use of memsearch.
- Checks of the lessons by a hook or a script. Lessons are advice.
- Lessons in the worker brief (see decision 9).

## Decisions

### 1. The conductor drafts the lessons, no agent

The conductor already holds the failure notes and the human's answers. A new agent would need them passed in, and would add a plugin file, tokens and a step. Alternative: a `bobbin-reviewer` agent on a small model. Rejected for now to keep Bobbin minimal. The user can add it later.

### 2. Parked file in the main checkout

Parked lines live in `.bobbin/lessons/<change>.md` in the main checkout. Alternative: `.bobbin/epics/<change>/lessons-pending.md`. Rejected because that folder is the epic worktree, and an untracked file there makes `commit-plan` fail.

### 3. Park first, always

The conductor parks every drafted line, also in an interactive session, and then asks. One path covers interactive and headless runs, and a session that ends during the question loses nothing. Alternative: park only in headless runs. Rejected because it needs two paths, and an interactive session can still end before the answer.

### 4. The epic script owns the parked file

A new `plugin/lib/lessons.js` holds the file logic. `plugin/scripts/epic.js` gets one subcommand:

```
node epic.js lessons <change>                                  -> { ok, change, parked, owned }
node epic.js lessons <change> --park <text> --topic <topic>    -> adds one line, same result
node epic.js lessons <change> --clear                          -> removes the file, same result
```

- A parked line is `- [<topic>] <text> (<change>, <YYYY-MM-DD>)`. The script adds the change name and the date of the day.
- `parked` is the list of parked lines, empty when there is no file.
- `owned` says whether the path `openspec/lessons.md` matches the `paths` of a component in `bobbin.yaml`. It is `null` when the config is invalid.
- `--park` and `--clear` cannot be used together (exit 2). `--park` without `--topic` is exit 2. An empty text is exit 2.
- The script uses `ensureBobbinDir`, so `.bobbin/.gitignore` exists.
- Lessons often hold backticks, for example `` `node --test` ``. The conductor passes the `--park` text exactly as it passes a commit `--message`: a quoted heredoc in Bash, a `@'...'@` here-string in PowerShell. Never put it in double quotes.

Using the script keeps the path and format in one place, and headless runs need only `Bash(node:*)`, which setup already shows. Alternative: the conductor writes the file with the Write tool. Rejected because the format would live in skill text, and the headless session would need a Write rule for `.bobbin/`.

### 5. Start and go report parked lines

`epic.js start` and `go.js <change>` return `parkedLessons`, the same list as `parked`. The conductor and `/bobbin:go` then need no extra call to find out whether to ask.

### 6. How the human is asked

The conductor and `/bobbin:go` use `AskUserQuestion` with one question per parked line, at most four per call. The options are "Add" and "Drop". The automatic "Other" answer is the edit: its text replaces the lesson text. After the last answer:

1. Write the added and edited lines into `openspec/lessons.md` with the Edit or Write tool, under their `## <topic>` heading. Remove the `[<topic>]` prefix. Keep `(<change>, <date>)`.
2. When the memo did not exist, start it with `# Lessons learned (written by Bobbin, edit freely)`.
3. Replace an existing line that says the same thing, instead of adding a second one.
4. Run `epic.js lessons <change> --clear`.
5. Count the lesson lines. Above 30, say so and name the oldest lines as candidates to remove.
6. When `owned` is false, say that a committed `openspec/lessons.md` would stop the next run, and show the path to add to a component. Do not edit `bobbin.yaml`.
7. Ask the human to commit `openspec/lessons.md`.

When `AskUserQuestion` is missing or returns no answer, the lines stay parked.

### 7. When lessons are drafted and asked about

| Moment | Interactive | Headless |
|---|---|---|
| Conductor step 1, `parkedLessons` not empty | ask (decision 6) | leave parked |
| Conductor step 9, run had friction (ready or held stories) | draft, park, ask | draft, park, list in summary |
| Conductor "Stop" decision, run had friction | draft, park, ask | not reached |
| Headless stop at the first question | not reached | draft, park, list in summary |
| `/bobbin:go` archive step, `parkedLessons` not empty | ask before the report and the archive | leave parked, say so |

Friction and the content rules are in the `lessons-learned` spec. Drafting is a judgment of the conductor, based on its failure notes. The skill text gives the rules and one example.

### 8. Cleanup removes the parked file

`epic-cleanup.js` removes `.bobbin/lessons/<change>.md` together with the gate files and reports it as `removed.lessons` (a list with zero or one path). `--dry-run` lists it. A parked file never adds to `needsForce`, so it never blocks the cleanup or the archive (the "soft" choice).

### 9. Defaults the user has not confirmed yet

These came from the exploration and can change before the run:

- Only the planner reads the memo: the planning skill and OpenSpec's skills through the config rule. The worker brief does not get lessons.
- A lesson about Bobbin itself, for example a missing permission rule, is named in the summary as a possible Bobbin issue. It is never parked or written to the memo.
- The memo size is about 30 lesson lines. The conductor and `/bobbin:go` warn above it. No script checks it.

### 10. The config rule goes under `rules.tasks`

Setup adds one rule after the story rules:

```
If `openspec/lessons.md` exists, read it before you write this artifact, and apply the
lessons that touch this change. Lessons are advice; they do not lift the other rules.
```

`plugin/lib/setup.js` gets `LESSONS_RULE`, `LESSONS_SNIPPET` and a `lessonsRule: { present, snippet }` check, found by the rule's first line. `plugin/commands/setup.md` adds it with the same three text-edit cases as the story rule. Alternative: also a `rules.design` entry. Rejected because setup would need new insertion cases, and the tasks are where most lessons apply.

## Risks / Trade-offs

- [A wrong lesson misleads the planner] -> The human approves every line, and the memo is a committed file that shows up in reviews.
- [A committed memo is unowned and stops the next run] -> `owned` in the script result, and the hint of decision 6.
- [Parked lines are lost when the human archives without `/bobbin:go`] -> Accepted (soft). The headless summary and the question at the end of the run already showed them.
- [The conductor drafts weak or general lessons] -> The content rules in the skill text, and the human can drop each line.
- [`openspec/lessons.md` changes in the main checkout while the epic branch is open] -> It is outside the change folder, so `epic.js start` and `go.js` do not treat it as an uncommitted plan file.

## Migration Plan

- Existing repositories run `/bobbin:setup` again to get the lessons rule. Without it, only the planning step reads the memo.
- Bobbin's own `openspec/config.yaml` gets the rule in this change.
- Rollback: remove the rule and the memo. Parked files are scratch data in `.bobbin/`.

## Manual checks

Run these after the epic is merged and before the archive. Use a scratch git repo with a valid `bobbin.yaml` whose OpenSpec component owns `openspec/**`, a change with one story, and a story step that fails until a file holds a marker. Start Claude with `--plugin-dir <stable copy of plugin/>`.

1. Headless park: set `retries: { worker: 2, escalator: 0, max_failed_verifications: 1 }` and tell the first attempt through the change's tasks to skip the marker. Run `claude -p "/bobbin:run <change>"`. Confirm that `.bobbin/lessons/<change>.md` holds at least one line with the change name and date, that `openspec/lessons.md` does not exist, and that the summary lists the parked lines.
2. Interactive resume: run `/bobbin:run <change>` in an interactive session. Confirm that the conductor asks about each parked line before a worker starts, that "Add" writes the line to `openspec/lessons.md`, and that the parked file is gone.
3. Archive step: park one line with `node <copy>/scripts/epic.js lessons <change> --park "Use PORT=0" --topic Tests`. Merge the epic and run `/bobbin:go <change>`. Confirm that it asks about the line before the report and the archive, and asks to commit `openspec/lessons.md` with the archive.
4. Clean run: run a change whose story passes on the first attempt. Confirm that no parked file exists and the conductor says nothing about lessons.
5. Planning: put a lesson in `openspec/lessons.md` that names a story split. Run the planning skill on a change with that split. Confirm that it follows the lesson.
