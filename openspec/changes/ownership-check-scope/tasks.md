# Tasks

## 1. Unowned files become a warning

Story: ownership-warning
Paths: plugin/lib/validate-config.js, plugin/lib/setup.js, plugin/commands/setup.md, test/lib/validate-config.test.js, test/lib/setup.test.js, test/packaging/scan.test.js, test/packaging/setup.test.js, test/packaging/stories.test.js, docs/design.md
Acceptance: an unowned tracked file gives the warning `unowned-file` in setup and `scan.js validate`, and no error or warning in any other `checkConfig` call

- [ ] 1.1 In `plugin/lib/validate-config.js`, make `unowned-file` a warning with the message from design.md ("stories cannot change them"). Keep the list cap of 20 plus a count. Verify with the changed tests `@ownership-check-scope unowned tracked file warns and is named` and `@ownership-check-scope unowned list is capped at 20 with a count` in `test/lib/validate-config.test.js`: `ok` is true, `errors` is empty, and the warning names the file.
- [ ] 1.2 Add the option `ownership` to `checkConfig`. With `ownership: true` it lists the tracked files. Without it, it passes `trackedFiles: null` and does not run `git ls-files`. Verify in `test/lib/validate-config.test.js` with a temp git repo holding an unowned file: `@ownership-check-scope checkConfig without ownership gives no unowned warning` and `@ownership-check-scope checkConfig with ownership warns about the unowned file`. Replace the old test that expects the error.
- [ ] 1.3 In `plugin/lib/setup.js`, call `checkConfig(repo, {ownership: true})`. In `plugin/commands/setup.md` §5, show `config.warnings` for a valid config, and say that stories cannot change unowned files. Verify with `@ownership-check-scope checkSetup reports an unowned file as a config warning` in `test/lib/setup.test.js` (`config.ok` is true and `config.warnings` holds `unowned-file`), and with a check in `test/packaging/setup.test.js` that `setup.md` names `config.warnings`.
- [ ] 1.4 In `test/packaging/scan.test.js`, change the unowned-file test to `@ownership-check-scope validate --file with an unowned file exits 0 and warns`: exit code 0, `ok` true, and a warning that names `README.md`. Update the comment in `test/packaging/stories.test.js` that says `checkConfig` rejects unowned files. Verify with `node --test --test-name-pattern "@ownership-check-scope( |$)" test/lib/*.test.js test/packaging/*.test.js`.
- [ ] 1.5 In `docs/design.md` §5, replace "Every tracked file belongs to a component." with the new rule: a file outside every component is allowed, setup warns about it, and stories cannot change it. Verify that `node --test test/lib/*.test.js test/packaging/*.test.js` passes.

## 2. `/bobbin:go` step for an invalid config

Story: go-config-step
Depends: ownership-warning
Paths: plugin/lib/go.js, plugin/commands/go.md, plugin/skills/conductor/SKILL.md, test/lib/go.test.js, test/packaging/go.test.js, test/packaging/conductor.test.js, docs/design.md
Acceptance: an invalid `bobbin.yaml` gives step `config`, and an unowned tracked file no longer stops the archive

- [ ] 2.1 In `plugin/lib/go.js`, call `checkConfig(repo)` before `checkChange`. When it fails, return step `config` with `errors`. Verify in `test/lib/go.test.js` with `@ownership-check-scope a step cmd that is a string gives config, not stories` and `@ownership-check-scope an unowned tracked file on a merged, ticked change gives archive`. Keep the existing `stories` tests passing.
- [ ] 2.2 In `plugin/commands/go.md`, add the row `config`: show `errors`, say to fix `bobbin.yaml` or to run `/bobbin:setup`, and end the call. Add `config` to the steps that end the call. Change the lessons text in the `archive` row to "stories cannot change `openspec/lessons.md` and setup warns about it". Verify with `@ownership-check-scope go.md names the config step and ends the call on it` in `test/packaging/go.test.js`.
- [ ] 2.3 In `plugin/skills/conductor/SKILL.md` step 6 of "Lessons", use the same new lessons text. Verify with `@ownership-check-scope the conductor's lessons hint no longer says the memo stops the next run` in `test/packaging/conductor.test.js`.
- [ ] 2.4 In `docs/design.md`, add the row "`bobbin.yaml` is not valid | `config`" above the `stories` row of the `/bobbin:go` table, and add `config` to the step list above it. Verify that `node --test` passes.
