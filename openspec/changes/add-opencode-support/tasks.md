# Tasks

Name every new or changed test with `@add-opencode-support` so the story filters select it.
Adapter tests load the staged package from `test/export/helpers/stage.js`, never `export/opencode/` itself.

## 1. Validate OpenCode model references
Story: model-config
Paths: plugin/lib/models.js, plugin/lib/validate-config.js, plugin/lib/opencode-models.js, test/lib/models.test.js, test/lib/validate-config.test.js, test/lib/opencode-models.test.js, test/fixtures/config/bobbin.yaml
Acceptance: `bobbin.yaml` accepts validated alias mappings without changing Claude model selection.

- [x] 1.1 Add parsing for `opencode.models`, including full references and optional variants; cover valid and invalid shapes with tagged tests in `test/lib/opencode-models.test.js`; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/lib/opencode-models.test.js`.
- [x] 1.2 Integrate the map into config validation while preserving alias ranks and Claude defaults; extend the tagged config and model tests; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/lib/models.test.js test/lib/validate-config.test.js test/lib/opencode-models.test.js`.

## 2. Create the export package
Story: export-package
Paths: export/opencode/package.json, export/opencode/package-lock.json, export/opencode/.gitignore, export/opencode/LICENSE, export/opencode/tested-versions.json, export/opencode/index.ts, test/export/package.test.js, openspec/config.yaml, docs/design.md, docs/privacy-and-safety.md
Acceptance: `export/opencode/` is an npm package with the pinned SDK, and `plugin/` is unchanged.

- [x] 2.1 Add the npm manifest of design decision 1 without its `prepack` script, the lockfile, `.gitignore`, the MIT license, `tested-versions.json` and a minimal `Plugin.define` entrypoint; pin `@opencode/plugin` 2.6.7; verify with `npm ci --ignore-scripts --prefix export/opencode` and with the tests in 2.2.
- [x] 2.2 Add tagged tests: the version matches the Claude manifest, the license text matches, the SDK is the only dependency, `index.ts` imports only the SDK, Node built-ins and package files, the export opens no network connection, and no file in `plugin/` names `export/` or the SDK; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/export/package.test.js`.
- [x] 2.3 Record the SDK and CLI in the third-party table, describe the export and the manual publishing steps in `docs/design.md`, describe the package boundary in the privacy page, and add `export/` to the repository layout and constraints in the `context` of `openspec/config.yaml`; verify with `node --test test/packaging/*.test.js test/lib/setup.test.js` and check the new links by hand.

## 3. Copy the shared code when packing
Story: export-copy
Paths: export/opencode/package.json, export/opencode/scripts/prepack.js, test/export/helpers/stage.js, test/export/copy.test.js
Depends: export-package
Acceptance: The packed package holds a fresh copy of the shared code and runs outside the repository.

- [x] 3.1 Add `scripts/prepack.js` as design decision 2 describes, with its copy function exported for a target folder, and the `prepack` script in the manifest; add tagged tests for changed, removed and missing sources and for different versions; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/export/copy.test.js`.
- [x] 3.2 Add the test helper `test/export/helpers/stage.js` that stages the whole package in a temporary folder; add a tagged test that runs `npm pack` on a temporary clone, checks the file list, unpacks the file outside the repository and starts the copied tier and epic scripts; verify with the command in 3.1.

## 4. Write the OpenCode prompts
Story: opencode-prompts
Paths: export/opencode/commands/**, export/opencode/skills/**, export/opencode/agents/**, test/export/prompts.test.js
Acceptance: OpenCode prompts preserve Bobbin's run rules using native tools, model references and headless behavior.

- [x] 4.1 Write the four commands, three skills and worker prompt with OpenCode tool names and absolute paths to `generated/scripts/`; add a tagged structural test for the inventory and for unresolved Claude variables; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/export/prompts.test.js` and compare the run rules with the Claude prompts by hand.

## 5. Register the native inventory
Story: native-inventory
Paths: export/opencode/index.ts, export/opencode/lib/registry.js, test/export/registry.test.js, test/packaging/docs.test.js, README.md, docs/quick-start.md
Depends: export-copy, opencode-prompts
Acceptance: OpenCode registers every Bobbin command, skill and worker without changing session defaults.

- [x] 5.1 Implement command, skill and worker registration with fake-context tests for IDs, modes, prompt bodies and unchanged defaults; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/export/registry.test.js`.
- [x] 5.2 Document in the README and quick start how to load the export from a clone, with `npm ci` and `node scripts/prepack.js`, and list the native inventory; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/packaging/docs.test.js` and check the installation links by hand.

## 6. Add host and model preflight
Story: model-preflight
Paths: export/opencode/index.ts, export/opencode/lib/host-check.js, export/opencode/commands/run.md, export/opencode/commands/go.md, export/opencode/commands/setup.md, test/export/host-check.test.js, test/packaging/docs.test.js, docs/design.md, docs/quick-start.md
Depends: model-config, native-inventory
Acceptance: Setup and run preflight resolve every effective alias and fail before git changes on an unsupported host or model.

- [x] 6.1 Implement `bobbin.host.check` with version, hook, skill, MCP and model discovery; resolve effective aliases with `ctx.model.list()` and cover missing, unavailable and variant references with tagged tests; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/export/host-check.test.js`.
- [x] 6.2 Call preflight from setup, run and the go run step without changing the parent model; extend the tagged tests; verify with the command in 6.1.
- [x] 6.3 Document `opencode.models`, alias strength and preflight failures; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/packaging/docs.test.js` and check the configuration example by hand.

## 7. Map worker permissions
Story: worker-permissions
Paths: export/opencode/index.ts, export/opencode/lib/permission-guard.js, test/export/worker-guard.test.js, test/packaging/docs.test.js, test/packaging/publishing-info.test.js, docs/design.md, docs/privacy-and-safety.md
Depends: native-inventory
Acceptance: OpenCode workers keep the existing git, MCP and skill limits without restricting the conductor.

- [x] 7.1 Implement permission evaluation for shell and MCP actions with the shared git rules, V2 name normalization and the existing failure modes; add tagged tests for commits, read-only git, server entries and tool entries; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/export/worker-guard.test.js`.
- [x] 7.2 Add skill allow-list checks and non-worker bypass tests; verify with the command in 7.1.
- [x] 7.3 Document the permission mapping, accepted guard limits and data visible to the hook; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/packaging/docs.test.js test/packaging/publishing-info.test.js` and check the guard examples by hand.

## 8. Verify workers before idle
Story: idle-verification
Paths: export/opencode/index.ts, export/opencode/lib/idle-gate.js, test/export/verify-gate.test.js, test/packaging/docs.test.js, test/packaging/publishing-info.test.js, docs/design.md, docs/privacy-and-safety.md, docs/quick-start.md
Depends: native-inventory
Acceptance: A failed OpenCode worker resumes before its parent can receive an unverified result.

- [x] 8.1 Implement `experimental.idle` registration and worker-event mapping; call the shared `gate.decide` with the OpenCode session ID and final message; add tagged tests for background work, other agents and missing hooks; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/export/verify-gate.test.js`.
- [x] 8.2 Resume blocked workers through `ctx.session.prompt` inside the hook and preserve pass, non-done and exhausted-budget outcomes; cover parent-notification ordering with tagged fake-context tests; verify with the command in 8.1.
- [x] 8.3 Document the idle gate, its privacy boundary and headless question behavior; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/packaging/docs.test.js test/packaging/publishing-info.test.js` and check the troubleshooting steps by hand.

## 9. Guard archive prompt admission
Story: archive-prompts
Paths: export/opencode/index.ts, export/opencode/lib/prompt-gate.js, test/export/archive-gate.test.js, test/packaging/docs.test.js, test/packaging/publishing-info.test.js, docs/design.md, docs/privacy-and-safety.md
Depends: native-inventory
Acceptance: Blocked OpenCode archive prompts become ordinary instructions with no archive skill attachment.

- [x] 9.1 Map `/opsx/archive` to the shared archive decision and implement prompt replacement with attachment removal and fail-closed errors; add tagged tests for blocked, allowed and alternate prompts; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/export/archive-gate.test.js`.
- [x] 9.2 Document replacement instead of native rejection, including its entry-point limits and visible prompt data; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/packaging/docs.test.js test/packaging/publishing-info.test.js` and check the archive examples by hand.

## 10. Share host-neutral report fields
Story: shared-report-fields
Paths: plugin/lib/report.js, plugin/lib/report-markdown.js, test/lib/report.test.js, test/lib/report-markdown.test.js
Acceptance: Report calculations accept full model references and OpenCode token fields without changing Claude output.

- [x] 10.1 Separate model aliases used for escalation from full model IDs used for display; add optional reasoning and single cache-write fields; preserve existing Claude records; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/lib/report.test.js`.
- [x] 10.2 Render host-appropriate token columns without inventing cache lifetimes and retain missing-data wording; add tagged rendering tests; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/lib/report-markdown.test.js test/lib/report.test.js`.

## 11. Read OpenCode session reports
Story: opencode-reports
Paths: export/opencode/index.ts, export/opencode/lib/session-report.js, export/opencode/commands/report.md, plugin/lib/report-markdown.js, test/lib/report-markdown.test.js, test/export/report.test.js, test/packaging/docs.test.js, docs/design.md, docs/privacy-and-safety.md, docs/quick-start.md
Depends: native-inventory, shared-report-fields
Acceptance: OpenCode reports use session APIs and shared calculations without reading transcripts or the database.

- [ ] 11.1 Implement paginated session discovery and conversion for conductors, workers, tools, forms, model references and usage, and pass the result to the shared `collect` through its replaceable session functions; add tagged fixtures for attempts, missing sessions and time splits; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/export/report.test.js`.
- [ ] 11.2 Return reports through `ctx.session.synthetic` and implement `--save`, unknown-change and error behavior; add a tagged test that the saved file has the same form as the Claude report script's file; verify with the command in 11.1.
- [ ] 11.3 Document session data, token fields, missing history and the no-database boundary; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/packaging/docs.test.js` and check the report troubleshooting links by hand.
- [ ] 11.4 Let the caller of the shared `render` replace the two Claude-only texts (the context tip that names `/plugin` and `/mcp`, and the note that Claude Code deletes transcripts), and pass OpenCode wording from the export; `plugin/` names no other host and the Claude output is unchanged; add tagged tests for both; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/lib/report-markdown.test.js test/export/report.test.js`.

## 12. Let a host replace the setup checks
Story: setup-host-option
Paths: plugin/lib/setup.js, test/lib/setup.test.js
Acceptance: `checkSetup` accepts replacements for the Claude-specific checks and behaves as before without them.

- [x] 12.1 Add the optional `host` argument of design decision 10 for the OpenSpec skill check with its fix command, the present permission rules and the needed permission rules; add tagged tests that the defaults are unchanged and that no Claude folder is read when `host` is given; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/lib/setup.test.js`.

## 13. Add OpenCode setup
Story: opencode-setup
Paths: export/opencode/index.ts, export/opencode/lib/setup.js, export/opencode/commands/setup.md, export/opencode/skills/bobbin-scan/SKILL.md, export/opencode/lib/host-check.js, test/export/host-check.test.js, test/export/verify-gate.test.js, test/export/setup.test.js, test/packaging/docs.test.js, docs/design.md, docs/privacy-and-safety.md, docs/quick-start.md
Depends: model-preflight, worker-permissions, setup-host-option
Acceptance: OpenCode setup initializes OpenSpec and shows native rules without writing host settings or reading Claude settings.

- [ ] 13.1 Implement OpenSpec skill detection and the initialization command for OpenCode, and pass them to the shared `checkSetup`; add tagged tests; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/export/setup.test.js`.
- [ ] 13.2 Combine the shared setup result with host preflight, available MCP servers and model mappings; generate ordered V2 permission objects without writing settings; extend the tagged tests; verify with the command in 13.1.
- [ ] 13.3 Document OpenCode setup, model selection, permissions, MCP hints and update commands; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/packaging/docs.test.js` and follow the quick-start links by hand.
- [ ] 13.4 Make `bobbin.host.check` refuse a run when the permission hook is missing or not registered, as it does for the idle hook; correct the outdated idle-gate comment in `test/export/host-check.test.js`; add tagged tests; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/export/host-check.test.js test/export/verify-gate.test.js`.

## 14. Add installer host selection
Story: installer-hosts
Paths: install/**, test/install/**, README.md, docs/quick-start.md, test/packaging/docs.test.js
Depends: export-copy, opencode-setup
Acceptance: The optional installer supports Claude, OpenCode and both, with Claude as the unchanged default.

- [ ] 14.1 Parse `--host` before work and share common checks across selected targets; read the OpenCode versions from `export/opencode/`; add tagged tests for default, both, invalid values, `--check` and `--yes`; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/install/*.test.js`.
- [ ] 14.2 Add consent-based installation of `@bandii/bobbin@<version>` and native inventory checks without editing host settings or offering Claude-only companions; cover a version that npm does not offer; extend tagged install fixtures and tests; verify with the command in 14.1.
- [ ] 14.3 Document host selection and repeat installation in the README and quick start; verify with `node --test --test-name-pattern "@add-opencode-support( |$)" test/packaging/docs.test.js` and `node --test` after every earlier story has landed.
