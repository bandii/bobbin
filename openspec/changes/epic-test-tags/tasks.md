# Tasks

## 1. Change placeholders and the added-line guard
Story: guard
Paths: plugin/lib/steps.js, plugin/lib/validate-config.js, plugin/lib/git.js, plugin/lib/gate.js, plugin/lib/epic-merge.js, test/lib/steps.test.js, test/lib/validate-config.test.js, test/lib/git.test.js, test/lib/gate.test.js, test/lib/epic-merge.test.js, test/packaging/verify-gate.test.js, test/packaging/epic.test.js, test/fixtures/config/**
Acceptance: story steps accept `{change}` and `{change_safe}`, and the gate and merge queue pass only when an added test line carries the change tag as design decisions 3 and 4 define it

The verify gate that runs this change is the installed one, which still wants the story ID (design decision 6). Name the new tests of this story `@epic-test-tags.guard ...`. Story `retag` converts them later.

- [x] 1.1 In `plugin/lib/steps.js`, add `changeOf(id)` (the ID up to the first `.`) and fill `{change}` and `{change_safe}` in `substitute` (design decision 2). In `plugin/lib/validate-config.js`, allow the two new placeholders and name all four in the unknown-placeholder message.

  Verify with tests in `test/lib/steps.test.js` and `test/lib/validate-config.test.js`: `add-upload.parser` gives `add-upload` and `add_upload`; `fix-login` gives `fix-login`; `{id}` and `{id_safe}` still work; `{story}` fails with `unknown-placeholder` and the message names `{change}`.
- [x] 1.2 In `plugin/lib/git.js`, add a helper that returns the added lines of one file: against `HEAD` including uncommitted and untracked files (an untracked file counts as all added), or between two refs (design decision 4).

  Verify with tests in `test/lib/git.test.js` on a temporary repo: an edited tracked file gives only the new lines; an untracked file gives all its lines; a committed edit between two refs gives only its added lines; a deleted file gives none.
- [x] 1.3 In `plugin/lib/gate.js`, change `hasTaggedTest` to take the change and an added-lines function, and match the tag with the boundary of design decision 3. Update the gate message to the form of design decision 4. In `plugin/lib/epic-merge.js`, use the same helper with the epic tip as base.

  Verify with tests in `test/lib/gate.test.js` and `test/lib/epic-merge.test.js`, one per scenario of the `verify-gate` delta: tag in an added line passes; `mark.add_upload` passes; tag only in old lines blocks; `@add-upload-v2` blocks; `@add-upload.parser` blocks; fix story and `tests: none` are exempt; mixed components block. Update the existing gate and merge tests and `test/packaging/verify-gate.test.js` whose test data uses the story-ID form (`@demo.parser`, `@epic.story-one`) to the change form. Run `node --test test/lib/*.test.js test/packaging/*.test.js`; all pass.

## 2. Brief, worker rule and scan proposals
Story: brief-scan
Depends: guard
Paths: plugin/lib/epic-prepare.js, plugin/agents/bobbin-worker.md, plugin/lib/scan.js, plugin/skills/bobbin-scan/SKILL.md, test/lib/epic-prepare.test.js, test/lib/scan.test.js, test/packaging/worker.test.js, test/packaging/scan.test.js, test/packaging/scan-skill.test.js
Acceptance: the brief asks for the change tag, and the scan proposes the filters and notes of the table in design decision 3

Name the new tests of this story `@epic-test-tags.brief-scan ...` (design decision 6).

- [ ] 2.1 In `plugin/lib/epic-prepare.js`, fill the tagging notes with the story ID (so `{change}` is replaced) and close the `## Test tagging` section with: "Tag every test you add or change with the change name `<change>`. A tag of another change already on a test stays; add yours next to it." In `plugin/agents/bobbin-worker.md`, change rule 3 to the change tag with the same rule about old tags.

  Verify with tests in `test/lib/epic-prepare.test.js` and `test/packaging/worker.test.js`: the brief of `add-upload.parser` names `add-upload` in the closing line and no longer asks for the story ID as a tag; a note with `@{change}` is filled with `@add-upload`; a fix story's brief has no tagging section; the worker file's rule 3 names the change tag.
- [ ] 2.2 In `plugin/lib/scan.js`, propose the story filters and `test_tagging` notes of the table in design decision 3, for each framework it detects today. In the pytest note, say to register the marker. In `plugin/skills/bobbin-scan/SKILL.md`, change the sample step to `@{change}( |$)`, and run the sample filter with a sample change name.

  Verify with tests in `test/lib/scan.test.js` and the packaging scan tests: for each framework the story step and note match the table; no proposed step contains `{id}` or `{id_safe}`; the skill file's sample uses `{change}`.

## 3. Docs
Story: docs
Paths: docs/**
Acceptance: the design doc, quick start and the idea note describe the change tag

- [x] 3.1 Update `docs/design.md` §5.1 (placeholders, `test_tagging`), §6 (tags) and §9 (zero-test guard on added lines), and `docs/quick-start.md` (sample `bobbin.yaml` with `{change}` filters, and a short note for repositories moving from story tags). Mark `docs/ideas/epic-test-tags.md` as adopted by this change.

  Verify with `grep -rn "{id}" docs/quick-start.md docs/design.md`: every remaining hit says `{id}` is optional, and none shows it as the tag filter.

## 4. Retag existing tests
Story: retag
Depends: guard, brief-scan
Paths: test/lib/**, test/packaging/**, test/install/**
Acceptance: no test name in `test/` uses the `@<change>.<key>` form, and a packaging test keeps it that way

Your brief and worker rule 3 come from the installed plugin and ask you to tag tests with `epic-test-tags.retag`. In this story, do not: it exists to remove story-ID tags. The comment in 4.1 satisfies the installed gate (design decision 6).

- [ ] 4.1 Add `test/packaging/test-tags.test.js`. It has a detector that finds test names (first argument of `test(`, `it(`, `describe(`) that start with `@<change>.<key>`, and a test named `@epic-test-tags every test name uses the change tag` that runs it over `test/lib`, `test/packaging` and `test/install` and expects none. Add a test named `@epic-test-tags the detector flags story-ID tags` that checks bare name strings: `@epic-test-tags.retag x` is flagged, `@epic-test-tags x` is not. Put the comment `// epic_test_tags_retag` at the top of the file; it satisfies the installed gate (design decision 6).

  Verify with `node --test test/packaging/test-tags.test.js`: the detector test passes, and the repo-wide test fails before 4.2 and passes after.
- [ ] 4.2 Retag every test name in `test/` from `@<change>.<key> rest` to `@<change> rest`, following design decision 7, with a one-off script you do not commit. Leave test data strings alone.

  Verify with `node --test`: all tests pass, the count of tests is the same as before the retag, and `git diff --stat` shows only test files.

**Workflow follow-up** (not tracked):

- After the epic is merged, the human updates `bobbin.yaml`: the `test_tagging` note asks for `@<change>` followed by a space, and the `plugin` and `install` story steps use `--test-name-pattern "@{change}( |$)"`. Then check with `node --test --test-name-pattern "@epic-test-tags( |$)"` that only this change's tests run.
- Run the manual checks in design.md.
- Archive the change.
