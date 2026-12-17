# Tasks

## 1. Glob matcher and cycle finder
Story: helpers
Paths: plugin/lib/glob.js, plugin/lib/graph.js, test/lib/glob.test.js, test/lib/graph.test.js
Acceptance: `matchGlob("src/**", "src/a/b.js")` is true and `findCycle` names every node of a cycle

- [x] 1.1 Implement `plugin/lib/glob.js` (`matchGlob(pattern, path)`, `isGlob(pattern)`, `samplePath(pattern)`) per design.md: `**` spans any number of segments including none, `*` and `?` stay within one segment, `{` or `[` in a pattern throws an "unsupported pattern" error; verify with `node --test test/lib/glob.test.js` covering `*` against root files only, `docs/**` against `docs` subfolders, `**/*.test.ts` at several depths, a literal path, and `samplePath("src/Upload/**")` giving `src/Upload/x`
- [x] 1.2 Implement `plugin/lib/graph.js` (`findCycle(nodes, edgesOf)`) returning the first cycle as names in order or `null`, skipping edges to unknown nodes; verify with `node --test test/lib/graph.test.js` for no cycle, a self-loop, `a → b → a`, a three-node cycle reached from an acyclic node, and stable output for the same input

## 2. Config validator
Story: config-validator
Paths: plugin/lib/validate-config.js, test/lib/validate-config.test.js, test/fixtures/config/**, docs/design.md
Depends: helpers
Acceptance: the design.md example config validates with no errors, and each failing scenario of the project-config spec gives its named error

- [x] 2.1 Implement `validateConfig(data, { trackedFiles, fileExists, models })` in `plugin/lib/validate-config.js` returning `{ ok, errors, warnings, config }` with the defaults from design.md filled in; verify with `test/lib/validate-config.test.js` that `test/fixtures/config/bobbin.yaml` (with a matching tracked-file list and `fileExists` true) gives no errors, and that an absent `parallel` yields `max_workers` 3 and `full_every_merges` 5
- [x] 2.2 Add component checks: `paths` required, `/`-only relative paths, unowned tracked files (`unowned-file`, listing at most 20 plus a count), unknown `depends_on` (`unknown-dependency` naming both), cycles via `findCycle` (`dependency-cycle` listing the components), unknown keys as warnings; verify with one test per spec scenario, and that `trackedFiles: null` skips the ownership check
- [x] 2.3 Add step checks for `story`, `component` and `full`: `name` present, `cmd`/`windows`/`macos` as non-empty string arrays (`shell-string` with "must be an argument array"), `timeout_minutes` positive with default 10, `unknown-placeholder` naming the placeholder, and a warning for `{id}` outside story steps; verify with tests for a string `cmd`, a `{story}` placeholder, `{id_safe}` accepted, and a missing timeout defaulting to 10
- [x] 2.4 Add limits and models: integer limits ≥ 1 except `retries.escalator` ≥ 0 (`bad-limit`), aliases checked with `models.js` (`unknown-model` naming component and value), effective per-component models merged over the top level, `weak-escalator` warning; verify with tests for `max_workers: 0`, `worker: gpt-4` in a component, `core` with `worker: opus` getting `opus` while others get `sonnet`, `docs` with `worker: haiku` keeping the top-level escalator, and `worker: opus, escalator: sonnet` warning
- [x] 2.5 Add `notes`/`test_tagging` checks (text or `{ file }`, pointer must exist via `fileExists`, `missing-notes-file` naming the file; inline text kept unchanged in `config`) and `checkConfig(repoRoot)` (loadConfig, `git ls-files -z` via `execFileSync` argument array, `fs.existsSync` under the root, "run /bobbin:setup" for a missing file, "line N" for broken YAML); verify with tests in a temp git repo: no `bobbin.yaml`, a YAML syntax error on line 3, an untracked-but-owned layout passing, and a tracked file outside every component failing
- [x] 2.6 Document the defaults and `checkConfig`/`validateConfig` in `docs/design.md` §5.1 (rules list); verify the listed defaults match the values the 2.1 test asserts, and run `node --test "test/lib/*.test.js"` with every test passing (Node 24 reads a bare directory argument as a file)

## 3. Story validator
Story: story-validator
Paths: plugin/lib/validate-stories.js, test/lib/validate-stories.test.js, test/fixtures/stories/**, bobbin.yaml, docs/design.md
Depends: helpers, config-validator
Acceptance: this change's own tasks.md passes the story validator against this repository's bobbin.yaml

- [x] 3.1 Implement `validateStories(parsed, { components })` in `plugin/lib/validate-stories.js` with `missing-paths` (also for an empty `Paths:`), `missing-story` in multi-group changes, `bad-key`, `duplicate-key`, `unknown-depends`, `story-cycle` via `findCycle`, and `checkbox-outside-group`, each naming the group heading and line; verify with `test/lib/validate-stories.test.js`: one test per change-planning validator scenario, plus `test/fixtures/stories/two-stories.md` passing against the `test/fixtures/config/bobbin.yaml` components and `single-story.md` giving exactly one `checkbox-outside-group` error for its stray checkbox on line 1
- [x] 3.2 Add the path check: literal paths matched directly, glob paths through `samplePath`, `/`-only relative paths, `path-outside-components` naming the story and the path; verify with tests that `src/Upload/**` passes against a `src/**` component and `tools/gen/**` fails against the fixture config
- [x] 3.3 Add `checkChange(repoRoot, change)`: reads `openspec/changes/<change>/tasks.md`, runs `checkConfig`, reports a missing `tasks.md` or an invalid config instead of checking paths, otherwise returns the story result; verify with temp-repo tests for a missing change, a broken config, and a valid change
- [x] 3.4 Add this repository's own `bobbin.yaml` in the root (components `plugin`, `install`, `openspec`, `repo` covering every tracked file, `node --test` steps as argument arrays, a `test_tagging` note) and a test that `checkConfig` on the repo root has no errors and that this change's `tasks.md` (skipped once archived, like the stories test) passes `validateStories` against it; verify `node --test test/lib/validate-stories.test.js` passes
- [x] 3.5 Document the story validator and its checks in `docs/design.md` §6 next to "A shared validator checks the format"; verify the listed checks match the error codes the 3.1 and 3.2 tests assert

## 4. Integration check
Story: integration
Paths: test/lib/**, test/packaging/**, test/install/**
Depends: config-validator, story-validator

- [x] 4.1 Run `node --test` from the repo root with no `node_modules` present; verify every test passes, including `test/packaging/inventory.test.js` with the new `plugin/lib/` files
- [x] 4.2 In a scratch copy of the design.md example layout, run `node -e "console.log(JSON.stringify(require('<abs>/plugin/lib/validate-stories.js').checkChange(process.cwd(), '<change>'), null, 2))"` on a valid change and on one with a dependency cycle; verify the first reports `ok: true` and the second a `story-cycle` message naming both stories
