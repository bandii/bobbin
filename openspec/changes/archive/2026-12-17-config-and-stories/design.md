# Design

## Context

`plugin/lib/config.js` loads `bobbin.yaml` and returns `{ status: "ok" | "missing" | "invalid", data, line, message }`. `plugin/lib/stories.js` parses `tasks.md` into groups (`key`, `id`, `paths`, `depends`, `acceptance`, `tasks`, `line`) plus `outside` checkboxes, and judges nothing. `plugin/lib/models.js` answers `isKnown` and `stronger` from `plugin/models.json` (haiku < sonnet < opus < fable). All hook code is plain Node with no npm dependencies, tested with `node --test`. The rules to enforce are in `openspec/specs/project-config/spec.md` and `openspec/specs/change-planning/spec.md`; see proposal.md for scope.

## Goals / Non-Goals

**Goals:**
- Two pure validators that take already-parsed data plus injected facts (tracked files, file existence, model list) and return every problem at once, so they are fast to unit-test and safe to call from hooks.
- Thin wrappers that gather those facts from a real repo, for the callers that come later.
- Messages a human can act on without reading code: each names the component, step, group or story, and the value.

**Non-Goals:**
- Running or resolving steps, selecting components from a diff, the planning step, git review: later changes.
- A command-line entry point. Callers are skills and hooks, which `require` the modules (or run `node -e` from a skill); Bobbin has no CLI.
- Detecting secrets in `bobbin.yaml`. The spec forbids storing them, but no check can tell a secret from an argument; the rule stays documentation.

## Decisions

**Result shape.** Both validators return `{ ok, errors, warnings }` where each problem is `{ code, message, where }`. `code` is a stable kebab-case id (`unowned-file`, `unknown-dependency`, `dependency-cycle`, `shell-string`, `unknown-placeholder`, `bad-limit`, `unknown-model`, `weak-escalator`, `missing-notes-file`, `missing-paths`, `missing-story`, `bad-key`, `duplicate-key`, `unknown-depends`, `story-cycle`, `path-outside-components`, `checkbox-outside-group`, ...) for tests and callers; `message` is the plain-language text; `where` points at the component/step or the `tasks.md` line. `ok` is `errors.length === 0`; warnings never fail. The config validator also returns `config`: the input with defaults filled in and each component's effective `models`. Alternative: throw on the first error. Rejected: the planning step and setup need the full list to show the human.

**Pure core, thin wrappers.** `validateConfig(data, { trackedFiles, fileExists, models })` and `validateStories(parsed, { components })` do no I/O. `checkConfig(repoRoot)` calls `loadConfig`, lists tracked files with `git ls-files -z` (argument array via `execFileSync`, no shell), checks pointer files with `fs.existsSync` under the repo root, and maps `missing` to "bobbin.yaml not found; run /bobbin:setup" and `invalid` to "bobbin.yaml line N: <problem>". `checkChange(repoRoot, change)` reads `openspec/changes/<change>/tasks.md`, runs `checkConfig`, and runs the story validator against the validated components; when the config itself is not valid it reports that instead of guessing at paths. Alternative: validators read files themselves. Rejected: harder to test and to reuse inside a hook that already has the data.

**Defaults.** `retries: { worker: 2, escalator: 1, max_failed_verifications: 3 }`, `models: { worker: sonnet, escalator: opus, fixer: opus }`, `parallel: { max_workers: 3, full_every_merges: 5 }`, step `timeout_minutes: 10`. These match the example in `docs/design.md` §5.1 and the spec's "Defaults apply" scenario, and get written into §5.1 as the documented defaults. Limits must be integers ≥ 1, except `retries.escalator`, which may be 0 (no escalation). `timeout_minutes` must be a positive number.

**Models.** Each component's effective models are the top-level models (after defaults) overlaid with its own `models` map. Every alias, top-level or per component, must be `isKnown`; an unknown key inside a `models` map is an error. `weak-escalator` is a warning, raised per component (and for the top level) when `stronger(worker, escalator) === worker`, i.e. the escalator is the same or weaker.

**Steps.** Steps live in each component's `story` and `component` lists and the top-level `full` list. A step needs a non-empty `name`; `cmd` must be a non-empty array of strings (a string gives `shell-string` with "must be an argument array"); `windows` and `macos`, when present, follow the same rule. Placeholders are found with `/\{([^{}]*)\}/g` over every argument; anything other than `id` or `id_safe` is `unknown-placeholder`. `{id}` in a `component` or `full` step gives a warning, since only story steps have a story ID to substitute.

**Ownership and paths.** Paths in `paths`, `tests` and story `Paths` must be relative, use `/`, and not contain `..`; a backslash or absolute path is an error. Every file from `git ls-files` must match at least one component `paths` glob; the error lists up to 20 unowned files and the count. Components are checked in config order so messages are stable.

**Glob matcher (`glob.js`).** One function, `matchGlob(pattern, path)`, compiled to a RegExp: `**` matches any number of segments (including none), `*` and `?` match within one segment, everything else is literal. No braces or character classes; the specs and examples use none, and a pattern containing `{`, `[` is reported as unsupported rather than silently mis-matched. Alternative: vendor `picomatch` like js-yaml. Rejected: a dozen lines cover the needed forms and keep the vendor folder small.

**Story path inside a component.** A story `Paths` entry is a glob, and the question is whether it lies inside some component's globs. A literal entry is matched directly. A glob entry is turned into a sample path by replacing each `**` segment with `x`, each `*` or `?` run with `x`, and the sample must match some component glob; e.g. `src/Upload/**` → `src/Upload/x`, which matches `src/**`. Alternative: true glob-subset checking. Rejected as complex for little gain; the sample catches the real mistake (a path in an area no component owns). This is a guard, not proof that every file the glob could match is owned.

**Cycles (`graph.js`).** `findCycle(nodes, edgesOf)` does a depth-first search in node order and returns the first cycle as a list of names (`a → b → a`), or `null`. Both validators use it, for `depends_on` and for `Depends`. Unknown names are reported separately and skipped in the cycle search.

**Story rules.** On top of the spec list: a key must match `^[a-z0-9]+(-[a-z0-9]+)*$` (`bad-key`), and an empty `Paths:` line counts as missing. Group names in messages use the heading text and line (`"## 2. Parser" (line 14)`). Lines the parser keeps as `unknownLines` are not errors; OpenSpec and humans may write prose there.

**Unknown keys in `bobbin.yaml`.** An unknown top-level or component key is a warning (likely a typo), not an error, so a newer config still loads with an older plugin.

**This repository's `bobbin.yaml`.** The human decided the repo gets its own `bobbin.yaml` in this change (written by the agent on request, then owned by the human). It is the first real input for `checkConfig`, and the config the first `/bobbin:run` on Bobbin will use.

## Risks / Trade-offs

- [The sample-path check accepts a story glob that only partly overlaps a component] → The conductor's later diff check against allowed paths and component ownership still catches files outside every component; the validator only needs to catch plans aimed at unowned areas.
- [`git ls-files` on a huge repo is slow for a hook] → Ownership needs it only in `checkConfig`, which setup and the conductor call once per run; hooks that only need steps can call `validateConfig` with `trackedFiles: null` to skip the ownership check.
- [Minimal glob syntax rejects braces some users expect] → The error says which pattern and suggests listing the paths separately; widening the matcher later does not change the API.
- [Warnings get ignored] → Callers show warnings next to errors; only errors block.
