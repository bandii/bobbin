# Proposal

## Why

The `project-scan` spec says how `bobbin-scan` proposes `bobbin.yaml`, but the skill is still a placeholder. Today every user writes `bobbin.yaml` by hand: components, test globs, story filters and the tag convention. That is the hardest part of adopting Bobbin, and a wrong story filter fails silently.

`/bobbin:setup` is next to build and must call the scan. Building the scan first lets the setup change call a finished step, the same way the planning step came before the conductor.

## What Changes

- **Scan script** `plugin/scripts/scan.js`. It is an internal helper like `stories.js` and prints one JSON line. It has three subcommands:
  - `detect`: finds the project markers in the tracked files and reads them. It returns one proposed component per project, with `paths`, `tests`, `depends_on`, the test framework, and the proposed `story`, `component` and `full` steps. It also returns the questions it cannot answer (for example two test scripts in one `package.json`), and the projects that an existing `bobbin.yaml` does not cover yet. It runs no test tool and changes no file.
  - `try`: runs one proposed `story` step with a sample story ID and reports the exit code and the end of the output. The sample ID can never match a real test, so an exit code of 0 means silent success on zero matches. The output is shown to the human as evidence only.
  - `validate`: runs the config validator on `bobbin.yaml`, or on YAML text given on stdin, so the skill can check a proposal before the human sees it.
- **Detection rules** (fixed, tested without `dotnet`, `npm`, `python` or `go` installed):
  - markers `*.sln`, `*.csproj`, `package.json`, `pyproject.toml`, `go.mod`;
  - `ProjectReference` in a `.csproj`, a dependency on another workspace package, and a local `replace` in `go.mod` become `depends_on`;
  - a .NET test project that references exactly one other project joins that project's component as its `tests`;
  - root files and folders no project owns go to a `repo` component with `tests: none`.
- **Story filter per framework**, with a matching `test_tagging` note:

  | Framework | Story filter | Tag in the test |
  |---|---|---|
  | xUnit | `--filter story={id}` | `[Trait("story", "<id>")]` |
  | NUnit, MSTest | `--filter TestCategory={id}` | `[Category]` or `[TestCategory]` |
  | Vitest, Jest | `-t @{id}` | `@<id>` in the test name |
  | node:test | `--test-name-pattern @{id}` | `@<id>` in the test name |
  | pytest | `-k {id_safe}` | `<id_safe>` in the test name |
  | Go | `-run {id_safe}` | `<id_safe>` in the test name |

  A framework without tag, category or name selection gets only `component` steps, and the skill asks how to handle its tests.
- **Scan skill** `plugin/skills/bobbin-scan/SKILL.md`, replacing the placeholder. The skill:
  1. runs `detect`, or stops and says so when it finds no project;
  2. asks the questions that `detect` returns;
  3. says that it will run the real test command, then runs `try` for each story filter, and warns about silent success on zero matches;
  4. builds the YAML proposal, with top-level `models` only, and checks it with `validate`;
  5. shows the proposal (for an existing file, only the additions);
  6. writes `bobbin.yaml` only after approval, and validates the written file.

  It mentions that a component can get its own `models`, and adds them only when the human asks.
- **Existing `bobbin.yaml`**: the skill adds new component blocks as text edits. It never rewrites the file, so comments, `notes` and the human's values stay as they are. A new framework's tag note goes into the new component's own `test_tagging`. A new `full` step is proposed in chat, not written.
- **Ownership rule.** `bobbin.yaml` stays the human's file. The scan is the one agent step that may write it, and only after the human approves the shown proposal.
- **Docs.** `docs/design.md` §5.1, §5.2 and §7 describe the script, the rules and the ownership exception. The README status line names the scan.

**Out of scope.**
- `/bobbin:setup` stays a placeholder. Calling the scan from setup belongs to the `project-setup` change. Until then the human starts the scan by asking for it.
- No guessing of component `models`, `mcp`, `retries` or `parallel` values. The proposal uses the defaults.
- No markers beyond the five in the spec (for example `Cargo.toml`, `pom.xml`). The skill can still propose a component for them by hand when the human asks.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `project-scan`:
  - "Detect components from project markers" adds the test-project and `repo` rules.
  - "Review before writing" says that updates are text additions that keep comments.
  - "Asks questions in the session" says that the skill validates the proposal before it shows it.
  - "Propose verification steps and story filters" says that the skill announces the sample run of the real test command.
- `project-config`: "One config file in the repo root" allows `bobbin-scan` to write the file after the human approves.
- `plugin-packaging`: a new requirement "Scan script" adds the script and what its subcommands report.

## Impact

- Code:
  - new `plugin/lib/scan.js` (detection from a file list and a file reader, no I/O of its own);
  - new `plugin/scripts/scan.js`;
  - `plugin/skills/bobbin-scan/SKILL.md`.
- Tests: new `test/lib/scan.test.js` with in-memory file trees, new `test/packaging/scan.test.js`, and `test/packaging/inventory.test.js`. The skill is checked with headless `claude -p --plugin-dir` runs in scratch repos.
- Docs: `docs/design.md` and `README.md`.
- No new dependencies. The config validator, the steps runner and the hooks do not change; the script reuses `validate-config.js`, `steps.js` and the vendored YAML reader.
