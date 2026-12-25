# Tasks

## 1. Give OpenCode its own config reader
Story: opencode-config
Paths: export/opencode/lib/opencode-models.js, export/opencode/lib/config.js, export/opencode/lib/host-check.js, export/opencode/lib/setup.js, export/opencode/lib/session-report.js, test/export/opencode-models.test.js, test/export/package.test.js
Acceptance: The OpenCode package owns all model-reference parsing, and existing alias-only host checks, setup and reports keep their behavior.

- [x] 1.1 Copy the parser into `export/opencode/lib/opencode-models.js` and its tests into `test/export/opencode-models.test.js`; the next story deletes the plugin originals. Accept `worker`, `escalator` and `fixer` beside the legacy aliases. Preserve the parsed reference shape and reject other keys and malformed references. Keep legacy coverage with its old tag and the new change tag. Verify with `node --test test/export/opencode-models.test.js`.
- [x] 1.2 Add the OpenCode config reader. Combine shared checks with top-level OpenCode parsing, parsed `config.opencode` output and component-block errors. The reader replaces the shared `config.opencode` output and never reports an OpenCode error twice, so it works both before and after the shared validator stops parsing the block. Switch the host check, setup and session report to it. Add a tagged package test for the new dependency boundary. Verify with `node --test test/export/opencode-models.test.js test/export/package.test.js test/export/host-check.test.js test/export/setup.test.js test/export/report.test.js`.

## 2. Keep Claude config host-neutral
Story: config-models
Paths: plugin/lib/opencode-models.js, plugin/lib/validate-config.js, plugin/lib/report.js, test/lib/opencode-models.test.js, test/lib/validate-config.test.js, test/lib/report.test.js, test/packaging/docs.test.js
Depends: opencode-config
Acceptance: Claude ignores host-owned config blocks, keeps its existing model behavior, and can rank an OpenCode worker attempt by its recorded role.

- [x] 2.1 Remove the OpenCode parser import, parsed `config.opencode` output and OpenCode errors from the shared validator. Accept host-owned `opencode` blocks without parsing their contents. Delete `plugin/lib/opencode-models.js` and `test/lib/opencode-models.test.js`; the OpenCode story has already added their replacements. Update shared tests to prove that malformed host blocks do not affect Claude validation or model roles. Verify with `node --test test/lib/validate-config.test.js`.
- [x] 2.2 Let a worker record carry an optional numeric `modelRank`. Prefer it over the alias rank when the report detects escalation, with worker and fixer at rank 0 and escalator at rank 1. Keep the alias fallback for old records. Add tagged tests for role-ranked and legacy attempts. Verify with `node --test test/lib/report.test.js`.
- [x] 2.3 Delete the obsolete test `@add-opencode-support the documented opencode.models examples are valid` from `test/packaging/docs.test.js`, which requires the deleted plugin parser, so the whole plugin component suite passes after this story; the docs story re-adds the documented-example coverage against the staged OpenCode parser. Keep the other tests in the file. Verify with `node --test test/packaging/docs.test.js`.

## 3. Resolve roles and report their attempts
Story: host-resolution
Paths: export/opencode/lib/host-check.js, export/opencode/lib/setup.js, export/opencode/lib/session-report.js, test/export/host-check.test.js, test/export/setup.test.js, test/export/report.test.js
Depends: opencode-config
Acceptance: The preflight prefers direct roles and checks remaining aliases only, while reports recognize escalation from the role recorded in new worker briefs.

- [x] 3.1 Resolve direct role entries before aliases. Skip alias mappings only where a direct role covers every use, including component model overrides. Preserve model and variant availability checks and name the role or alias in failures. Add tagged tests for role precedence, component aliases, mixed fallbacks, unavailable references and unchanged legacy results. Verify with `node --test test/export/host-check.test.js`.
- [x] 3.2 Keep setup joined to the expanded host-check result. Add tagged setup coverage for valid role entries and for a failing role reference. Change no host settings. Verify with `node --test test/export/setup.test.js`.
- [x] 3.3 Read `MODEL_ROLE` from each new worker brief and pass its numeric rank to the shared report. Keep alias resolution for sessions without the line. Add tagged report tests with direct role references, including equal references for two roles, and a legacy session. Verify with `node --test test/export/report.test.js`.

## 4. Dispatch roles and guide configuration
Story: dispatch-models
Paths: export/opencode/commands/run.md, export/opencode/commands/go.md, export/opencode/commands/setup.md, export/opencode/skills/conductor/SKILL.md, export/opencode/skills/bobbin-scan/SKILL.md, test/export/prompts.test.js
Depends: host-resolution
Acceptance: The conductor uses role references first and records the attempt role, while setup and scan guide users toward direct role references.

- [ ] 4.1 Update the OpenCode run, go and conductor prompts to select a role reference first and an effective alias reference second. Append `MODEL_ROLE: worker|escalator|fixer` to each worker brief. Add a tagged test to `test/export/prompts.test.js` that the conductor prompt names all three role lines. Preserve the existing component-fixer, retry roles and progress reporting. Verify the prompt diff by hand and run `node --test test/export/prompts.test.js test/export/prompt-fingerprints.test.js`.
- [ ] 4.2 Update setup and scan guidance to propose role references first and legacy aliases second. Review all changed prompt twins and confirm that Claude needs no matching change. Verify the diff by hand and run `node --test test/export/prompts.test.js test/export/prompt-fingerprints.test.js`.

## 5. Document and integrate the OpenCode improvements
Story: docs
Paths: docs/quick-start.md, docs/design.md, test/packaging/docs.test.js
Depends: dispatch-models
Acceptance: Users can configure role overrides without alias remapping and understand the host boundary, legacy fallback and escalation information in reports.

- [ ] 5.1 Replace the primary model example with `worker`, `escalator` and `fixer` references. Document precedence, global coverage of component roles, alias fallback and role lines in reports. Explain that Claude ignores host-owned blocks and that OpenCode validates them. Re-add the documented-example test against the staged OpenCode parser with the new change tag. Also add a tagged test there that the plugin has no OpenCode model parser. Verify with `node --test test/packaging/docs.test.js` and review the rendered diff.
- [ ] 5.2 Run the complete automated suite and strict change validation. Confirm that the live model-dispatch checks remain listed in `design.md`, not as completed tasks. Verify with `node --test` and `openspec validate opencode-model-overrides --strict`.
