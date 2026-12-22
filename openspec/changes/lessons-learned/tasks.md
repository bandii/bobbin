# Tasks

## 1. Lessons rule in Bobbin's own OpenSpec config
Story: own-config
Paths: openspec/config.yaml
Acceptance: `openspec/config.yaml` holds the lessons rule of design decision 10 as the last `rules.tasks` entry, and the other four entries are unchanged

- [x] 1.1 In `openspec/config.yaml`, add the lessons rule of design decision 10 as a new `- |` entry at the end of `rules.tasks`. Keep the other content as it is.

  Verify: `node -e "const y=require('./plugin/lib/vendor/js-yaml.js');const d=y.load(require('fs').readFileSync('openspec/config.yaml','utf8'));console.log(d.rules.tasks.length, d.rules.tasks[4].startsWith('If \`openspec/lessons.md\` exists'))"` prints `5 true`, and `openspec validate lessons-learned` passes.

## 2. Parked lessons script
Story: lessons-script
Paths: plugin/lib/lessons.js, plugin/scripts/epic.js, plugin/lib/epic-start.js, test/lib/lessons.test.js, test/lib/epic-start.test.js, test/packaging/epic.test.js
Acceptance: `epic.js lessons <change>` parks, lists and clears lines as in design decision 4, and `epic.js start` returns `parkedLessons`

- [ ] 2.1 Create `plugin/lib/lessons.js` with the parked file path `.bobbin/lessons/<change>.md`, and functions to read the parked lines, add one line, clear the file, and tell whether `openspec/lessons.md` is owned (design decision 4). Use `ensureBobbinDir` and the glob helper that `validate-config.js` uses.

  Verify with tests in a new `test/lib/lessons.test.js`, named `@lessons-learned.lessons-script ...`: a park adds `- [Tests] <text> (<change>, <YYYY-MM-DD>)` with a fixed date; two parks give two lines in order; reading a missing file gives `[]`; clear removes the file and is safe when it is missing; `.bobbin/.gitignore` exists after a park; `owned` is true for a component with `openspec/**`, false for `openspec/changes/**` only, and null for an invalid config; lines of another change are not read.
- [ ] 2.2 In `plugin/scripts/epic.js`, add the subcommand `lessons <change> [--park <text> --topic <topic> | --clear]` with the exit codes of design decision 4. Add it to the usage text and the header comment.

  Verify with tests in `test/packaging/epic.test.js`, named `@lessons-learned.lessons-script ...`: a park then a plain call prints `parked` with one line; `--clear` prints `parked: []`; `--park` with `--clear`, `--park` without `--topic`, and an empty text each exit 2 with an `error`.
- [ ] 2.3 In `start` of `plugin/lib/epic-start.js`, return `parkedLessons` (design decision 5), also for a resumed run.

  Verify with tests in `test/lib/epic-start.test.js`, named `@lessons-learned.lessons-script ...`: with one parked line `start` returns it; without a parked file it returns `[]`; a resumed run returns it too.

## 3. Cleanup removes parked lessons
Story: cleanup
Depends: lessons-script
Paths: plugin/lib/epic-cleanup.js, test/lib/epic-cleanup.test.js
Acceptance: `cleanup <change>` removes and reports the parked file as in design decision 8, and the file never adds to `needsForce`

- [ ] 3.1 In `plugin/lib/epic-cleanup.js`, add `removed.lessons` and remove the parked file with the gate files. Update the header comment.

  Verify with tests in `test/lib/epic-cleanup.test.js`, named `@lessons-learned.cleanup ...`: a merged epic with a parked file removes it and lists it in `removed.lessons`; `--dry-run` lists it and keeps it; a parked file alone gives an empty `needsForce`; the parked file of another change stays.

## 4. Go script reports parked lessons
Story: go-script
Depends: lessons-script
Paths: plugin/lib/go.js, test/lib/go.test.js
Acceptance: every `go.js <change>` result for an active change has `parkedLessons`

- [ ] 4.1 In `nextStep` of `plugin/lib/go.js`, add `parkedLessons` to the result of an active change (design decision 5). Results for an archived or unknown change do not have it.

  Verify with tests in `test/lib/go.test.js`, named `@lessons-learned.go-script ...`: a change at the `archive` step with one parked line returns it; a change at the `run` step returns `[]` without a parked file; an unknown change has no `parkedLessons`.

## 5. Conductor drafts, parks and asks
Story: conductor-text
Depends: lessons-script
Paths: plugin/skills/conductor/SKILL.md, test/packaging/conductor.test.js
Acceptance: the conductor skill drafts, parks and asks about lessons at the moments of design decision 7, with the rules of the `lessons-learned` spec and the steps of design decision 6

- [ ] 5.1 In `plugin/skills/conductor/SKILL.md`, add the `lessons` subcommand to "Scripts" and `parkedLessons` to what `start` returns. Add a section `## Lessons` with: what friction is; the content rules (repository only, would have saved an attempt or a question, no general advice, Bobbin lessons named as a possible Bobbin issue and never parked); park every line first, passing the `--park` text like a commit `--message` (design decision 4); the asking steps of design decision 6; and one example line. Point to the section from step 1, step 7 ("Stop" and headless) and step 9.

  Verify with tests in `test/packaging/conductor.test.js`, named `@lessons-learned.conductor-text ...`: the body names `epic.js` `lessons`, `--park`, `--clear` and `parkedLessons`; the section `## Lessons` exists; it names `openspec/lessons.md`, "Add" and "Drop", and "Bobbin issue"; it says a run without friction drafts nothing; it says to pass the `--park` text with a heredoc or a here-string, like `--message`; it says not to edit `bobbin.yaml` and not to commit; steps 1, 7 and 9 mention lessons.

## 6. Go command asks before the archive
Story: go-text
Depends: go-script
Paths: plugin/commands/go.md, test/packaging/go.test.js
Acceptance: the `archive` step of `/bobbin:go` asks about parked lessons before the report and the archive, never blocks on them, and asks to commit `openspec/lessons.md` with the archive

- [ ] 6.1 In `plugin/commands/go.md`, change the `archive` row: when `parkedLessons` is not empty, ask about the lines first with the steps of design decision 6, then go on. Ask the human to commit the report, the archive and `openspec/lessons.md` together. In "Rules", add that parked lessons never stop the archive, and that a headless call leaves them parked and says so.

  Verify with tests in `test/packaging/go.test.js`, named `@lessons-learned.go-text ...`: the `archive` row names `parkedLessons`, `epic.js` `lessons` `--clear` and `openspec/lessons.md`; the rules say parked lessons do not block the archive.

## 7. Planning reads the memo
Story: planning-text
Paths: plugin/skills/planning/SKILL.md, test/packaging/planning-skill.test.js
Acceptance: the planning step reads `openspec/lessons.md` when it exists and treats the lessons as advice that does not lift its rules

- [x] 7.1 In step 4 ("Read") of `plugin/skills/planning/SKILL.md`, add `openspec/lessons.md` when it exists: apply the lessons that touch the change, as advice. Add to "Rules" that lessons do not lift the rules, as for notes.

  Verify with a test in `test/packaging/planning-skill.test.js`, named `@lessons-learned.planning-text ...`: the body names `openspec/lessons.md` in step 4 and says lessons do not lift the rules.

## 8. Setup offers the lessons rule
Story: setup-rule
Depends: own-config
Paths: plugin/lib/setup.js, plugin/commands/setup.md, test/lib/setup.test.js, test/packaging/setup.test.js
Acceptance: `setup.js check` reports `lessonsRule` as in design decision 10, and the setup command adds it after the story rules with text edits

- [ ] 8.1 In `plugin/lib/setup.js`, add `LESSONS_RULE`, `LESSONS_SNIPPET` and `lessonsRule: { present, snippet }` to the result of `checkSetup` (design decision 10). Export the two constants.

  Verify with tests in `test/lib/setup.test.js`, named `@lessons-learned.setup-rule ...`: `LESSONS_RULE` equals the last `rules.tasks` entry of this repository's `openspec/config.yaml`; a config without the rule gives `present: false` and the snippet; a config with it gives `present: true`; the snippet appended under `rules.tasks` after the story snippet loads as YAML with the four rules in order.
- [ ] 8.2 In `plugin/commands/setup.md`, add `lessonsRule` to the result fields. After the story rule part, say: when `lessonsRule.present` is false, show the snippet, ask, and add it with the same three text-edit cases, after the story rule entries. On a decline, say that OpenSpec's skills will not read the memo, while the planning step still does.

  Verify with a test in `test/packaging/setup.test.js`, named `@lessons-learned.setup-rule ...`: the body names `lessonsRule` and `openspec/lessons.md`, and says what a decline means.

## 9. Documentation
Story: docs
Depends: cleanup, conductor-text, go-text, planning-text, setup-rule
Paths: docs/design.md, README.md, docs/ideas/lessons-learned.md
Acceptance: the docs describe the memo, the parked file, when the human is asked, and the setup rule, and the idea page says it is built

- [ ] 9.1 In `docs/design.md`, describe the memo `openspec/lessons.md`, the parked file `.bobbin/lessons/<change>.md`, the `lessons` subcommand, the moments of design decision 7, the cleanup of the parked file, and the lessons rule of setup. Change the line of the idea list so it points to this change instead of a parked idea.

  Verify: `grep -n "lessons.md" docs/design.md` finds the memo text, and `grep -n "epic.js lessons\|lessons <change>" docs/design.md` finds the subcommand.
- [ ] 9.2 In `README.md`, add a short section "Lessons learned": what the memo is, that the human approves every line, that headless runs park the lines, and that `/bobbin:go` asks before the archive.

  Verify: `grep -n "openspec/lessons.md" README.md` finds the section.
- [ ] 9.3 In `docs/ideas/lessons-learned.md`, set the status to built by the change `lessons-learned`, and add a short list of the decisions that changed the idea: no agent, park first, `.bobbin/lessons/<change>.md`, any run with friction, soft archive.

  Verify: `grep -n "Status" docs/ideas/lessons-learned.md` shows the new status.
