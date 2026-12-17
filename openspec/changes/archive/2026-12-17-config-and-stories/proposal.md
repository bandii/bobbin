# Proposal

## Why

The first change shipped readers for `bobbin.yaml` (`plugin/lib/config.js`) and `tasks.md` (`plugin/lib/stories.js`), but they report what they find and judge nothing. Every later part of Bobbin (setup, the conductor, the planning step, `verify-gate`) has to know whether a config and a change's stories are valid before it acts on them. The `project-config` and `change-planning` specs define those rules; this change builds the two shared validators that apply them, so later changes can call one function instead of each re-checking the files.

## What Changes

- Add a **config validator** (`plugin/lib/validate-config.js`) that checks a parsed `bobbin.yaml` against the `project-config` spec and returns plain-language errors and warnings plus the config with defaults filled in:
  - missing file ("run `/bobbin:setup`") and YAML parse errors with the line, reusing `loadConfig`;
  - components: `paths` required, every tracked file owned by a component, `depends_on` names known, no dependency cycle, paths use `/`;
  - verification steps (`story`, `component`, `full`): `name` present, `cmd` and the `windows`/`macos` overrides are argument arrays of strings (a shell string is rejected with "must be an argument array"), `timeout_minutes` positive, no placeholder other than `{id}` and `{id_safe}`;
  - `retries`, `models`, `parallel`: positive limits, defaults for missing values, model aliases known in `plugin/models.json`, component `models` merged over the top-level ones, and a warning when a component's effective escalator is not stronger than its worker;
  - `notes` and `test_tagging`: text or `{ file: <path> }`, and a pointer must name an existing file.
- Add a **story validator** (`plugin/lib/validate-stories.js`) that checks the output of `parseStories` against the `change-planning` spec: `Paths` present, `Story` present in a multi-group change, key format and uniqueness, known `Depends`, no cycle, each path inside a component of `bobbin.yaml`, and no checkbox outside a group.
- Add two small shared helpers they both need: a `/`-path glob matcher (`plugin/lib/glob.js`) and a cycle finder (`plugin/lib/graph.js`). No new dependencies.
- Add tests with `node --test` and fixtures for each failing scenario of both specs.
- Document the default values and the validator entry points in `docs/design.md`.

**Out of scope (validators only).** Nothing calls the validators yet; wiring them into `/bobbin:setup`, `/bobbin:run`, the planning skill and the hooks belongs to the changes that implement those parts. Also left to later changes: running steps (platform override selection, placeholder substitution, timeouts), selecting components from changed files, the planning step itself, and the git review flow of `change-planning`.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. This change implements the validation requirements of the existing `project-config` and `change-planning` specs as written; no requirement changes, so the change sets `skip_specs: true`. Details the specs leave open (error shape, how a story glob is judged to lie inside a component, unknown keys, which limits may be zero) are recorded in `design.md`.

## Impact

- New files in `plugin/lib/`: `glob.js`, `graph.js`, `validate-config.js`, `validate-stories.js`; new tests in `test/lib/` and fixtures in `test/fixtures/`.
- `plugin/lib/config.js` and `plugin/lib/stories.js` stay as they are; the validators build on them.
- New `bobbin.yaml` in the repository root: Bobbin's own config, so later changes can run under `/bobbin:run` (added at the human's request).
- `docs/design.md` §5.1 and §6 gain the default values and a pointer to the validators.
- No runtime npm dependencies; the inventory test in `test/packaging/` must still pass.
- Bootstrap note: `/bobbin:run` is still a placeholder, so this change is applied with `/openspec-apply-change`. Its `tasks.md` uses the story format, and its own `tasks.md` becomes a test input for the story validator.
