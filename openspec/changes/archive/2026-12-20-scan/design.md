# Design

## Context

Motivation and scope: see proposal.md. What exists today:
- `plugin/skills/bobbin-scan/SKILL.md` is a placeholder that refuses to write `bobbin.yaml`.
- `plugin/lib/validate-config.js`:
  - `validateConfig(data, { trackedFiles, fileExists, models })` checks parsed config without I/O;
  - `checkConfig(repoRoot)` loads `bobbin.yaml` and lists tracked files with `listTrackedFiles`.
- `plugin/lib/config.js`: `parseConfig(text)` parses YAML with the vendored js-yaml and reports the line of a parse error.
- `plugin/lib/steps.js`: `runStep(step, { id })` resolves the `windows`/`macos` key, fills in `{id}` and `{id_safe}`, starts the argument array without a shell, and returns `{ ok, code, timedOut, tail }`. A `.cmd` file on Windows needs its full name (`npm.cmd`), because no shell resolves it.
- `plugin/scripts/stories.js` and `tier.js` set the pattern for internal scripts: one JSON line on stdout, exit 0, 1 or 2, and `{ ok: false, error }` on a thrown error. Skills call them as `node "${CLAUDE_PLUGIN_ROOT}/scripts/<name>.js"` (design §18 confirms the expansion in skills).
- Checked 2026-12-20: `node --test --test-name-pattern "@zz-nothing" <file>` exits 0 when no test matches. Bobbin's own repo is therefore a live case of silent success on zero matches.

## Goals / Non-Goals

**Goals:**
- Put every fixed rule (markers, references, frameworks, filters) in tested code. Leave the questions and the approval to the skill.
- Test detection with fixture trees, without `dotnet`, `npm`, `python` or `go` installed.
- Never lose a line of an existing `bobbin.yaml`.
- Let the setup change call the skill unchanged.

**Non-Goals:**
- Calling the scan from `/bobbin:setup` (see proposal, out of scope).
- Proposing component `models`, `mcp`, `retries` or `parallel` values.
- Changing an existing component on its own. The skill can show a difference for an existing component, but it changes that component only when the human asks.
- Counting selected tests in the script. Each runner prints this differently, so the skill reads the output.

## Decisions

### 1. Detection in a pure library, I/O in the script
`plugin/lib/scan.js` exports `detectProjects(files, readFile)` and `buildProposal(projects, files, existing)`. `files` is a list of repo-relative paths with `/`. `readFile(path)` returns the text or `null`. `plugin/scripts/scan.js` lists the files and reads them from disk.

The file list is `git ls-files --cached --others --exclude-standard`: tracked files plus new files that git does not ignore. A project that is not committed yet is still found, and `node_modules/` and `bin/` stay out when the repo ignores them.

Alternatives considered:
- **The skill uses Glob and Read itself.** The rules would live only in a prompt, and no test could check them.
- **Walk the disk.** This would read ignored folders such as `node_modules/` and build output.

### 2. Detection rules
| Marker | Project | Name | Framework from | `depends_on` from |
|---|---|---|---|---|
| `*.csproj` | its folder | file name without `.csproj`, lowercase, `.` → `-` | `PackageReference`: `xunit*`, `NUnit`, `MSTest*` | `ProjectReference` |
| `package.json` | its folder | `name` without scope, or the folder name | `devDependencies` and `dependencies`: `vitest`, `jest`; `scripts.test` with `node --test` | a dependency that names another workspace package |
| `pyproject.toml` | its folder | `[project] name`, or the folder name | `pytest` in any dependency list, or `[tool.pytest.ini_options]` | none |
| `go.mod` | its folder | last segment of `module` | always `go test` | `replace` with a local path (`./`, `../`) to another module |
| `*.sln` | no project | – | – | – |

Further rules:
- **Test projects.** A `.csproj` with a test framework that references exactly one other project joins that project's component. The test project's folder goes into both `paths` and `tests`. Example: `test/Core.Tests/Core.Tests.csproj` references `src/Core/Core.csproj` → component `core` with `paths: ["src/Core/**", "test/Core.Tests/**"]` and `tests: ["test/Core.Tests/**"]`.
- **Tests of other projects.** The `tests` globs come from the framework:
  - Vitest and Jest: `<dir>/**/*.test.*` and `<dir>/**/*.spec.*`;
  - node:test: `<dir>/test/**`;
  - pytest: `<dir>/tests/**` and `<dir>/test/**`;
  - Go: `<dir>/**/*_test.go`.

  The script keeps only the globs that match at least one file. When none match, it adds a question.
- **Workspaces.** A root `package.json` with `workspaces` is not a project of its own. Its workspace packages are projects. Its root test script, if any, becomes a `full` step.
- **Nested projects.** A project inside another project's folder stays separate. The outer component's `paths` list its own top-level entries, without the nested folder, so no file has two owners.
- **Project in the repo root.** The component owns each top-level folder that holds the project's files, except `docs/` and `.github/`. The root files go to `repo`.
- **`repo` component.** It always exists with `tests: none`. Its `paths` cover the root files (`*`) and each top-level folder that no project owns. Folders are listed as `<folder>/**` so the result is easy to read.
- **Name clashes.** A second component with the same name gets the folder name added (`core`, `core-tools`).

### 3. Steps and filters
| Framework | `story` step | `component` step | `full` step |
|---|---|---|---|
| xUnit | `dotnet test <proj> --nologo --filter story={id}` | `dotnet build <src>`, `dotnet test <proj> --nologo` | `dotnet test <sln> --nologo` when one `.sln` exists |
| NUnit, MSTest | `dotnet test <proj> --nologo --filter TestCategory={id}` | as xUnit | as xUnit |
| Vitest | `npm test --prefix <dir> -- -t @{id}` | `npm test --prefix <dir>` | root test script |
| Jest | same as Vitest | same | same |
| node:test | `node --test --test-name-pattern @{id} <tests>` | `node --test <tests>` | – |
| pytest | `python -m pytest <dir> -k {id_safe}` | `python -m pytest <dir>` | – |
| Go | `go test ./<dir>/... -run {id_safe}` | `go test ./<dir>/...` | `go test ./...` from the root module |

- Every step that starts `npm` also gets `windows` with `npm.cmd` (see Context).
- The result includes a `test_tagging` text with one line for each framework found. The Bobbin repo's own text is an example of the form.
- A component with tests in a framework the script does not know gets `component` steps only when it can name a command. Otherwise it gets no steps. In both cases the script adds an `untaggable` question.

### 4. Questions instead of guesses
`detect` returns `questions`, each `{ component, kind, message, options }`. Kinds:
- `test-command`: two plausible commands, for example `scripts.test` and `scripts.test:unit`;
- `no-tests-found`: a framework without matching test files;
- `untaggable`: no tag, category or name selection;
- `test-project-ambiguous`: a test project that references several projects;
- `unknown-framework`.

The skill asks each question and edits the proposal from the answer. The script never asks anything.

### 5. Script interface
```
node scan.js detect
node scan.js try '<step JSON>'
node scan.js validate [--stdin]
```
- **`detect`** prints `{ ok, projects, proposal, questions, existing }`:
  - `proposal` is the full config object (`test_tagging`, `components`, `full`, top-level `models` with the defaults), ready to dump as YAML;
  - `existing` is `null` without `bobbin.yaml`;
  - otherwise `existing` is `{ components, newComponents }`. A component is new when none of its project folders lies under the `paths` of an existing component. It also lists the questions for new components only.
  - Exit 0 always, unless the scan cannot run (2). A repo with no project gives `projects: []` and only the `repo` component.
- **`try`** writes no file itself (a test command it starts can, for example `dotnet test` writes `bin/` and `obj/`). It runs one step through `runStep` with the sample ID `bobbin-scan.sample` and `timeout_minutes` from the step (default 10). It prints `{ ok: true, id, cmd, code, timedOut, tail, zeroMatchCode }`:
  - `zeroMatchCode` is `true` for the documented zero-match codes (pytest 5, Microsoft.Testing.Platform 8);
  - exit 0 when the step ran, whatever its exit code;
  - exit 2 when the step JSON is invalid or the program cannot start.

  The sample ID can never match a real test, so the verdict comes from the exit code:

  | Runner exit code | Verdict |
  |---|---|
  | 0 | Silent success on zero matches: give the warning |
  | `zeroMatchCode: true` | The runner reports zero matches itself |
  | Any other non-zero code | A real problem, such as bad filter syntax or a build error: show the tail and ask |

  The tail is evidence for the human only. Do not count tests from it. For example, `node --test --test-name-pattern @zz-nothing` prints `tests 1` (the file entry) although no test ran (checked 2026-12-20).
- **`validate`** runs `validateConfig` on `bobbin.yaml`, or on YAML read from stdin with `--stdin`. It uses the tracked files and the plugin's model list. It prints `{ ok, errors, warnings }` and exits 0 or 1, or 2 when no YAML can be read.

The step goes as a JSON argument because a skill can pass it in one Bash call without a temp file. The validator gets YAML on stdin for the same reason. Every call starts with `node`, so one permission rule `Bash(node:*)` covers the skill:
- `node "${CLAUDE_PLUGIN_ROOT}/scripts/scan.js" try '{"name":"test","cmd":["npm","test","--","-t","@{id}"]}'`: the JSON in single quotes, which Git Bash, macOS and Linux shells all pass unchanged;
- `node "${CLAUDE_PLUGIN_ROOT}/scripts/scan.js" validate --stdin <<'EOF'` followed by the YAML and `EOF`: a quoted heredoc, so the shell expands nothing in it.

Alternatives considered:
- **`try` reads the step from a proposal file in `.bobbin/`.** This adds data that lives between calls, which "Internal plugin scripts" allows only for the planning copy.
- **`try` decides "zero tests" itself.** This needs one output parser per runner. The skill reads the tail and the exit code.

### 6. Writing the file
- **New file.** The skill writes the YAML with the Write tool. It writes the top-level keys in the order of design §5.1. It adds a comment line at the top: `# Proposed by bobbin-scan; owned by you. Edit freely.`
- **Existing file.** The skill uses the Edit tool to insert each approved component block at the end of the `components:` map. Indentation matches the file. It changes no other line. It does not load and dump the YAML, because js-yaml drops comments.
  - A new framework's tag note goes into the new component block as its own `test_tagging` (design §5.1 allows it per component). The top-level `test_tagging` stays as it is.
  - The skill does not write to `full:`. It names a proposed `full` step in chat, and the human adds it.
- In both cases the skill runs `validate` after writing. When this fails, the skill shows the errors and asks. It does not change the file again on its own.

### 7. Skill procedure
1. Run `detect`. When `existing` lists no new components and no questions, report that the file is up to date and stop.
2. Ask the `questions` one at a time. Apply the answers to the proposal.
3. Say which command the sample run uses and that it runs the real tests. Then run `try` for each `story` step. Report per component the exit code and the verdict from the table in Decision 5:
   - exit 0: the filter selected zero tests, and the runner reports success. Give the silent-success warning from the spec;
   - a zero-match code: the filter selected zero tests, and the runner reports it;
   - another code or a start error: show the tail and ask how to change the filter.
4. Dump the proposal as YAML and run `validate --stdin`. Fix errors, or ask the human when the fix is not clear.
5. Show the YAML for a new file, or only the added blocks for an existing one. Mention that a component can get `models: { worker: opus }` or `{ worker: haiku }`, and add it only when asked.
6. Ask for approval. On decline, write nothing and stop.
7. Write as in Decision 6, then run `validate`. Report the result.

The description in the frontmatter names `/bobbin:setup` and a user who asks to create or update `bobbin.yaml`.

### 8. Ownership rule
`project-config` says that agents do not edit `bobbin.yaml`. The scan is the one exception, after the human approves. Design §5.1 gets the same sentence. The planning skill does not change; it still proposes components in chat.

## Risks / Trade-offs

- [The sample run starts the user's real test command, which can be slow or have side effects] → The skill names the command first. Each run stops at `timeout_minutes`. The human can say "skip" and the skill records the filter as unchecked.
- [Marker reading by pattern, not by a full XML or TOML parser] → Read only the few fields in Decision 2 with plain patterns. Fixture tests cover the common forms: one `ProjectReference` per line, `Include` with `\` or `/`, and `[project]` versus `[tool.poetry]`. Anything else becomes a question, not a guess.
- [Text insertion into an existing file can produce bad YAML when the file uses flow style (`components: { ... }`)] → After writing, `validate` catches it. Before writing, the skill checks that `components:` is in block style. When it is not, it shows the block and asks the human to paste it.
- [A runner ignores the filter and runs every test, then exits 0] → The exit code alone gives the silent-success warning, which is still true. The skill also shows the tail, so the human can see that tests ran.
- [MTP projects use `--filter-trait` instead of `--filter`] → Detect `TestingPlatformDotnetTestSupport` or `UseMicrosoftTestingPlatformRunner` in the `.csproj` and propose `--filter-trait story={id}` there. The sample run confirms it.

## Open Questions

- Which form of `--filter-trait` current Microsoft.Testing.Platform versions accept. The sample run shows it on a real project; the fixture test fixes only the proposed text.
