# Tasks

## 1. Notes roles and the opt-in skill limit in the config
Story: config
Paths: plugin/lib/notes.js, plugin/lib/validate-config.js, test/lib/notes.test.js, test/lib/validate-config.test.js
Acceptance: `bobbin.yaml` accepts the notes roles of design decisions 1 to 3, a skills list that is not set is `null`, and `plugin/lib/notes.js` has the shared helper of design decision 4

- [x] 1.1 Create `plugin/lib/notes.js` with `noteText(note, root)` (design decision 4). Text is returned trimmed. `{ file }` gives "Read `<path.join(root, file)>` for these notes." Anything else gives null. Do not change `epic-prepare.js` in this story.

  Verify with tests in a new `test/lib/notes.test.js`, named `@agent-notes.config ...`: text with skill names comes back unchanged apart from outer whitespace; a pointer gives a line with the joined path; `undefined`, `null` and `''` give null.
- [x] 1.2 In `plugin/lib/validate-config.js`, accept the role map for top-level `notes` (design decisions 1 and 2). Set `config.notes` to the overall note and `config.roleNotes` to `{ worker, conductor }` (design decision 3).

  Verify with tests in `test/lib/validate-config.test.js`, named `@agent-notes.config ...`: three roles, with text and with a pointer, land in `config.notes` and `config.roleNotes`; plain text and `{ file }` land in `config.notes` and leave both role notes undefined; a missing file under `conductor` fails with `missing-notes-file` and `where` equal to `notes.conductor`; `{ planner: "x" }` fails with `bad-notes` and names the three roles; `{ file, worker }`, `{}` and a role with a number fail with `bad-notes`; a component with `notes: { worker: "x" }` fails with `bad-notes` and a message that says "top level"; `{ worker: null }` is valid and counts as not set.
- [x] 1.3 In the same file, set `config.skills.worker` and `config.skills.planning` to `null` when the list is not set (design decisions 7 and 10). A `worker` key without a value fails with `bad-skills` and the hint of design decision 7.

  Verify with tests named `@agent-notes.config ...`: no `skills` gives `{ worker: null, planning: null }`; only `planning` gives `worker` equal to `null`; `worker: []` gives `[]`; `worker: null` fails with `bad-skills` and a message that contains `[]`. Replace the old test `@worker-skills.config no skills gives empty lists`.

## 2. Worker brief and worker rule
Story: brief
Depends: config
Paths: plugin/lib/epic-prepare.js, plugin/agents/bobbin-worker.md, test/lib/epic-prepare.test.js, test/packaging/worker.test.js
Acceptance: the brief holds the overall, worker and component notes in this order, never the conductor notes, and its Skills section follows design decision 9

- [x] 2.1 In `plugin/lib/epic-prepare.js`, use `noteText` from `plugin/lib/notes.js`, add the worker note after the overall note, and end the `## Notes` section with the text of design decision 5. Apply it to fix stories too.

  Verify with tests in `test/lib/epic-prepare.test.js`, named `@agent-notes.brief ...`: with all three roles set, the brief holds the overall, worker and component notes in this order and does not hold the conductor note; a worker note that names a skill is unchanged; a worker pointer gives the absolute path in the worktree; the closing text is present; a fix story's brief holds the overall and worker notes; a config without notes has no `## Notes` section. Update the existing pointer assertion in `@epic-execution.prepare brief has paths, notes and test tagging with the ID filled in` to the new wording.
- [x] 2.2 In `skillsLine`, handle `null` as in design decision 9.

  Verify with tests named `@agent-notes.brief ...`: without `skills` the brief says "You may use any installed skill except `bobbin:` skills"; with only `planning` it says the same and does not name the planning skill; with `worker: []` it says "You may use no skills."; with a list it names the entries. Replace the tests `@worker-skills.worker brief without skills says none` and `@worker-skills.worker planning-only skills are not in the brief`.
- [x] 2.3 In `plugin/agents/bobbin-worker.md`, replace rule 9 with the text of design decision 9. In the list of what the conductor gives, name the overall, worker and component notes.

  Verify in `test/packaging/worker.test.js`: replace `@worker-skills.worker body has the skill rule` with `@agent-notes.brief body has the skill rule`, which checks the new first sentence, that `bobbin:` skills are always blocked, and that a skill does not lift the rules.

## 3. Skill guard without a list
Story: guard
Depends: config
Paths: plugin/hooks/worker-guard.js, test/packaging/worker-guard.test.js
Acceptance: without `skills.worker` a worker may call any named skill except `bobbin:` skills, and every other skill check stays as it is

- [x] 3.1 In `checkSkill` of `plugin/hooks/worker-guard.js`, allow the call when `config.skills.worker` is `null` and the skill name is non-empty text (design decision 8). Keep the order of the checks. Update the header comment.

  Verify with tests in `test/packaging/worker-guard.test.js`, named `@agent-notes.guard ...`: without a `skills` map, `db-migration` exits 0; with only `skills.planning`, an unlisted skill exits 0; with `worker: []`, a skill exits 2 with "allows no skills"; without a `skills` map, `bobbin:conductor` exits 2 and a missing skill name exits 2; an invalid `bobbin.yaml` exits 2. Replace the test `@worker-skills.guard without a skills map every worker skill is blocked`. Keep the other `@worker-skills.guard` tests.

## 4. Conductor notes
Story: conductor
Depends: config
Paths: plugin/lib/epic-start.js, plugin/skills/conductor/SKILL.md, test/lib/epic-start.test.js, test/packaging/conductor.test.js
Acceptance: `epic.js start` returns the overall and conductor notes, and the conductor skill follows them within the limits of design decision 6

- [x] 4.1 In `start` of `plugin/lib/epic-start.js`, return `conductorNotes`: the texts of the overall note and then the conductor note, made with `noteText` and the main checkout as root (design decision 6).

  Verify with tests in `test/lib/epic-start.test.js`, named `@agent-notes.conductor ...`: with three roles the list holds the overall and conductor notes in this order and not the worker note; a pointer gives the absolute path in the main checkout; without notes the list is empty; a resumed run returns the notes too.
- [x] 4.2 In `plugin/skills/conductor/SKILL.md`, add `conductorNotes` to what `start` returns, add the section `## Notes from bobbin.yaml` with the five rules of design decision 6, point to it in step 1, and say in step 9 to do what the notes ask for before the branch is reported as ready.

  Verify with tests in `test/packaging/conductor.test.js`, named `@agent-notes.conductor ...`: the body names `conductorNotes`; the section exists; it says that notes never remove a check, that a missing skill does not stop the run, and that findings are shown to the human; step 9 mentions the notes.

## 5. Planning and setup texts
Story: texts
Depends: config
Paths: plugin/skills/planning/SKILL.md, plugin/commands/setup.md, test/packaging/planning-skill.test.js, test/packaging/setup.test.js
Acceptance: the planning skill follows design decision 10 and the setup command follows design decision 11

- [x] 5.1 In `plugin/skills/planning/SKILL.md`, extend step 4 to read the overall notes (text, `{ file }` or `notes.overall`) and to ignore `notes.worker` and `notes.conductor`. Change the **Skills** line in step 5 to the three cases of design decision 10. Keep the sentence that a skill does not lift the rules, and say the same for notes.

  Verify in `test/packaging/planning-skill.test.js` with tests named `@agent-notes.texts ...`: the text names `notes.overall`; it says not to follow the worker and conductor notes; without a list it allows only the skills the overall notes name; with an empty list it calls no skills. Replace the test `@worker-skills.planning empty list means no skills`.
- [x] 5.2 In section 6 of `plugin/commands/setup.md`, tell the human to add a `Skill(<name>)` rule for each skill that `notes` in `bobbin.yaml` name, and say that setup does not find these names itself.

  Verify in `test/packaging/setup.test.js` with a test named `@agent-notes.texts ...`: the body mentions `Skill(<name>)` and `notes` in the permissions section.

## 6. Documentation
Story: docs
Depends: brief, guard, conductor, texts
Paths: docs/design.md, README.md, docs/examples/compound-engineering.md
Acceptance: the docs describe the three roles, who gets which note, the opt-in skill limit and its risk, and no page says that a missing list blocks skills

- [x] 6.1 In `docs/design.md`:
  - In the example config of §5.1, show `notes` with the three roles, one of them a pointer. Correct the comments of the `skills` map.
  - In the rule on `notes` and `test_tagging`, describe the roles, the short form, who gets which note, that the text can name skills and files, and that notes do not lift Bobbin's rules.
  - In the **Skills** rule, describe the opt-in limit with the cases of design decision 7, and the planning cases of design decision 10.
  - In §7, correct the `bobbin-worker` and `worker-guard` rows. In the run section, say that the conductor gets `conductorNotes` from `epic.js start`.
  - In the permission text of §4, add the reminder of design decision 11.

  Verify: `grep -n "overall:" docs/design.md` finds the example and `grep -n "conductorNotes" docs/design.md` finds the run section; `grep -n "No list means no skills" docs/design.md` finds nothing.
- [x] 6.2 In `README.md`, add a short section on notes: the three roles with one line each, the short form, and that a note is guidance and not a guard, so anything that must pass belongs in the verify steps. Correct the "`worker-guard` and skills" bullet and the skill limits: any skill except `bobbin:` without a list, `skills: { worker: [...] }` to limit, `skills: { worker: [] }` for none, and the wider subagent gap without a list.

  Verify: `grep -n "conductor:" README.md` and `grep -n "worker: \[\]" README.md` each find a line.
- [x] 6.3 In `docs/examples/compound-engineering.md`, correct the statements that are no longer true. Say that a note is enough to use a skill, and that the `skills` map shown is the optional strict form. Do not add a new sample.

  Verify: `grep -n "bobbin.yaml" docs/examples/compound-engineering.md` finds the text on `notes`; every sentence that says workers may call only listed skills also names the `skills.worker` setting.

## 7. Wait for IDE hooks and linters
Story: settle
Depends: brief
Paths: plugin/agents/bobbin-worker.md, test/packaging/worker.test.js
Acceptance: the worker instructions say to let IDE hooks, formatters and linters finish before the final result, in every repository and without a setting in `bobbin.yaml`

- [x] 7.1 In `plugin/agents/bobbin-worker.md`, add rule 10: "**Let hooks and linters finish.** IDE hooks, formatters and linters can change files some seconds after your last edit. Before you finish, check `git status` and `git diff --stat` until two checks in a row, a few seconds apart, show the same. Keep formatting-only changes in your allowed paths, and fix what a linter reports. If files changed after you ran the story steps, run them again."

  Verify in `test/packaging/worker.test.js` with a test named `@agent-notes.settle ...`: the body names hooks, formatters and linters, says to check until nothing changes, and says to run the story steps again after a change.
