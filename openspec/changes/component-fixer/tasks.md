# Tasks

## 1. Config rules for the fixer
Story: config
Paths: plugin/lib/validate-config.js, test/lib/validate-config.test.js
Acceptance: a component fixer without a top-level fixer fails validation, and the same fixer on both levels gives one warning

- [x] 1.1 In `plugin/lib/validate-config.js`, add `ownFixer` to each component of the checked config: the valid alias that the component sets, or `null` (design decision 2). Keep `models` as it is.

  Verify in `test/lib/validate-config.test.js` with `@component-fixer ownFixer holds only the component's own value`.
- [x] 1.2 Add the error `missing-fixer` (design decision 5). It names the component and `models.fixer`.

  Verify with `@component-fixer a component fixer without a top-level fixer fails`, `@component-fixer no component fixer keeps the default` and `@component-fixer a wrong top-level fixer gives only unknown-model`.
- [x] 1.3 Add the warning `same-fixer` with the text of design decision 6.

  Verify with `@component-fixer the same fixer on both levels warns and names the component` and `@component-fixer an inherited or different fixer gives no warning`.

## 2. Component fixer in the epic script
Story: epic-script
Paths: plugin/lib/epic-start.js, plugin/lib/epic-prepare.js, test/lib/epic-start.test.js, test/lib/epic-prepare.test.js
Depends: config
Acceptance: `epic.js prepare <change>.fix-<n>` returns the component fixer of the last merged story in `model.component`, and `epic.js start` returns the `same-fixer` warnings

- [x] 2.1 In `plugin/lib/epic-start.js`, change `fixModels` to `fixModels(config, paths)` with the result of design decision 3. Use the strongest `ownFixer` of the components from `storyComponents`. Without paths, `component` is `null`.

  Verify in `test/lib/epic-start.test.js` with `@component-fixer fixModels takes the strongest own fixer and ignores components without one` and `@component-fixer fixModels without paths has no component fixer`. Update the existing test of `fixModels`.
- [x] 2.2 In `plugin/lib/epic-prepare.js`, find the last merged story of the change for a fix story (design decision 1) and pass its `paths` to `fixModels`.

  Verify in `test/lib/epic-prepare.test.js` in a temp repo, with commits that carry `Story:` trailers on the epic branch: `@component-fixer prepare takes the fixer from the last merged story`, `@component-fixer prepare skips fix stories and other changes` and `@component-fixer prepare without a merged story has no component fixer`. Update the existing test of the fix story's `model`.
- [x] 2.3 In `start`, add the `same-fixer` warnings of `checkConfig` before the story warnings, and no other config warning.

  Verify in `test/lib/epic-start.test.js` with `@component-fixer start returns the same-fixer warning` and `@component-fixer start does not return other config warnings`.

## 3. Conductor text
Story: conductor-text
Paths: plugin/skills/conductor/SKILL.md, test/packaging/conductor.test.js
Depends: epic-script
Acceptance: the conductor skill uses the component fixer once and then the top-level fixer, and says that a gate block alone is not friction

- [x] 3.1 In `plugin/skills/conductor/SKILL.md`, update `prepare` under "Scripts" and step 6. For a fix story, `model.component` is the model of the first attempt when it is not `null`. Then `retries.worker` plus `retries.escalator` attempts follow with `model.worker`. Say which model each attempt uses.

  Verify in `test/packaging/conductor.test.js` with `@component-fixer step 6 names model.component for the first attempt and the attempts after it`. The test also checks that the texts "(the fixer model) for every attempt" and "all with the fixer model" are gone.
- [x] 3.2 In the friction paragraph of the section "Lessons", add: a verify-gate block that the worker fixes in the same attempt is not friction.

  Verify with `@component-fixer the Lessons section says that a gate block alone is not friction`.

## 4. Design page
Story: docs
Paths: docs/design.md, test/packaging/docs.test.js
Depends: epic-script
Acceptance: `docs/design.md` describes the component fixer, the required top-level fixer, the warning, and what counts as friction

- [ ] 4.1 Update `docs/design.md`:
  - In the section on `bobbin.yaml`, say that a component can set its own `fixer`, that the top-level `fixer` must then be set, and that equal models give a warning.
  - In the section on the epic branch, say that the component fixer of the last merged story gets one attempt, and that the top-level fixer follows.
  - In the section on lessons, say that a failed check that the worker fixes itself does not count.

  Verify by reading the three sections against the spec deltas of this change, and run `node --test test/lib/*.test.js test/packaging/*.test.js`.
- [ ] 4.2 Add `test/packaging/docs.test.js` with a node:test test that reads `docs/design.md` and checks the three additions of 4.1: a component's own `fixer` with the required top-level `fixer` and the warning, the one attempt of the component fixer before the top-level fixer, and that a check the worker fixes itself is not friction.

  Verify with `@component-fixer the design page describes the component fixer and friction`.
