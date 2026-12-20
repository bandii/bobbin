# Tasks

## 1. Detection library
Story: detect
Paths: plugin/lib/scan.js, test/lib/scan.test.js
Acceptance: `detectProjects` and `buildProposal` turn in-memory file trees into a proposal that passes `validateConfig` with the same file list, for .NET, Node, Python and Go trees, without any of those tools installed

- [x] 1.1 Create `plugin/lib/scan.js` with `detectProjects(files, readFile)` per design.md Decision 2:
  - the five markers; `*.sln` only recorded for the `full` step;
  - names, frameworks and `depends_on` from the table (`ProjectReference` with `\` or `/`, workspace dependencies, local `replace` in `go.mod`);
  - a .NET test project with exactly one reference joins that project; with several it raises `test-project-ambiguous`;
  - a root `package.json` with `workspaces` is not a project;
  - MTP detection (`TestingPlatformDotnetTestSupport` or `UseMicrosoftTestingPlatformRunner`).

  Use only Node built-ins and plain patterns, no XML or TOML parser. Keep trees as in-memory objects in the tests (no marker files in the repo, because Bobbin's own notes forbid a `package.json`).

  Verify with tests in `test/lib/scan.test.js` named `@scan.detect ...`, one per `project-scan` scenario: "Two projects found", "Project reference becomes dependency", "Test project joins the tested project" and "Workspace dependency". Also test a Go `replace`, a pytest `pyproject.toml` (`[project]` and `[tool.poetry]` forms) and a name clash.
- [x] 1.2 Add `buildProposal(projects, files, existing)` per design.md Decisions 2 to 4:
  - `paths` and `tests` globs, nested projects without double owners, a root-level project, and the `repo` component with `tests: none`;
  - `story`, `component` and `full` steps from the Decision 3 table, with `windows` and `npm.cmd` for every `npm` step;
  - the `test_tagging` text, top-level `models` defaults, and no component `models`;
  - `questions` of the five kinds;
  - with `existing` (parsed `bobbin.yaml`), `newComponents` holds only projects whose folders no existing component covers.

  Verify with `@scan.detect ...` tests:
  - "Every tracked file has an owner": the proposal passes `validateConfig` with `trackedFiles` set to the tree's files;
  - "npm on Windows";
  - "Existing config": one new project gives exactly one entry in `newComponents`;
  - "Nothing new": empty `newComponents`;
  - a Vitest package with `test` and `test:unit` scripts gives a `test-command` question;
  - an unknown framework gives `untaggable` and no `story` step;
  - an MTP test project gets `--filter-trait`.

## 2. Scan script
Story: script
Paths: plugin/scripts/scan.js, test/packaging/scan.test.js, test/packaging/inventory.test.js
Depends: detect
Acceptance: `node plugin/scripts/scan.js detect|try|validate` in a temp git repo prints one JSON line, exits 0, 1 or 2 as in design.md Decision 5, and never changes a file

- [x] 2.1 Create `plugin/scripts/scan.js` per design.md Decision 5:
  - main checkout from `process.cwd()`; file list from `git ls-files --cached --others --exclude-standard`;
  - `detect` calls the library and reads an existing `bobbin.yaml` with `parseConfig`;
  - `try '<step JSON>'` runs the step through `runStep` with the ID `bobbin-scan.sample` and reports `code`, `timedOut`, `tail` and `zeroMatchCode`;
  - `validate [--stdin]` uses `validateConfig` with the tracked files, `fileExists` and the plugin's model list;
  - thrown errors print `{ ok: false, error }` with exit 2.

  Verify with `test/packaging/scan.test.js` (`@scan.script ...`), spawning the script in temp git repos:
  - "Detection changes nothing": `git status --porcelain` is the same before and after, and an untracked new project is found;
  - "Sample run result": a `node --test --test-name-pattern @{id}` step on a repo with one untagged test gives exit 0 with `code: 0`;
  - a step whose program does not exist gives exit 2;
  - "Proposal validated from stdin": YAML that leaves `README.md` unowned exits 1 with that file in the error, and no `bobbin.yaml` exists afterwards;
  - `validate` without `--stdin` on a valid `bobbin.yaml` exits 0;
  - an unknown subcommand and bad step JSON exit 2.
- [x] 2.2 Add `scripts/scan.js` to the required parts in `test/packaging/inventory.test.js`. Verify with `node --test test/packaging/inventory.test.js`: it passes, and the built-ins-only check covers the new script.

## 3. Scan skill
Story: skill
Paths: plugin/skills/bobbin-scan/SKILL.md, test/packaging/scan-skill.test.js
Depends: script
Acceptance: `SKILL.md` holds the scan procedure of design.md Decisions 6 and 7, `claude plugin validate plugin` passes, and `node --test test/packaging/inventory.test.js` still passes

- [x] 3.1 Replace the placeholder `plugin/skills/bobbin-scan/SKILL.md` with the procedure in design.md Decisions 6 and 7:
  - frontmatter `name: bobbin-scan`, and a description that names `/bobbin:setup` and a user who asks to create or update `bobbin.yaml`;
  - script calls through `node "${CLAUDE_PLUGIN_ROOT}/scripts/scan.js"`;
  - the steps detect, questions, announced sample run, validate proposal, show, approve, write, validate file;
  - the silent-success warning text from the `project-scan` spec;
  - the verdict from the exit code (Decision 5 table), never a test count read from the tail;
  - text edits only for an existing file: new component blocks with their own `test_tagging`, no write to `full:`, and the flow-style check;
  - every script call starts with `node`: the `try` step JSON in single quotes, and `validate --stdin` with a quoted heredoc (`<<'EOF'`);
  - the models hint, with no component `models` unless asked.

  Verify that `claude plugin validate plugin` passes and that `node --test test/packaging/inventory.test.js` still passes.
- [x] 3.2 Add `test/packaging/scan-skill.test.js` with `@scan.skill ...` tests that read `SKILL.md`:
  - the frontmatter `name` is `bobbin-scan` and the description names `/bobbin:setup` and `bobbin.yaml`;
  - every script call is `node "${CLAUDE_PLUGIN_ROOT}/scripts/scan.js"` with a `detect`, `try` or `validate` subcommand;
  - `validate --stdin` uses a quoted heredoc (`<<'EOF'`).

  Verify with the story step.

## 4. Docs
Story: docs
Paths: docs/design.md, README.md
Depends: skill

- [ ] 4.1 Update `docs/design.md`:
  - §5.1: the ownership rule names the scan as the one exception, after approval;
  - §5.2: the scan script and its subcommands, the detection rules, the filter table, the question kinds, and text-only updates;
  - §7: the `bobbin-scan` row names `plugin/scripts/scan.js`.

  Verify each statement in §5.2 against a test name from 1.x or 2.x, or a step in `SKILL.md`.
- [ ] 4.2 Update the README status line: the `bobbin-scan` skill and `plugin/scripts/scan.js` are implemented, and `/bobbin:setup` is still a placeholder. Verify that `node --test` passes from the repo root.

## 5. Headless scan check
Story: skill-check
Paths: docs/design.md
Depends: skill
Acceptance: headless `claude -p` runs in scratch repos write a valid `bobbin.yaml` after approval, write nothing after a decline, and add only the new component to an existing file

Not for a worker: a worker cannot start a nested `claude -p` (design §18). Run this group with `/openspec-apply-change`.

- [ ] 5.1 Headless check, run with `/openspec-apply-change` and not inside a worker (design §18: auto mode refuses a nested `claude -p` from a worker). Set up:
  - a stable copy of `plugin/` outside the repo;
  - a scratch git repo with `README.md`, `docs/guide.md`, and a node:test project `tools/` (a `package.json` with `"test": "node --test"` and one untagged test in `tools/test/`).

  Run `claude -p "<prompt>" --plugin-dir <copy> --allowedTools Skill Read Glob Grep Edit Write "Bash(node:*)" "Bash(git:*)"`. The prompt asks for the scan and approves the proposal in advance. Confirm:
  - `bobbin.yaml` exists and `node <copy>/scripts/scan.js validate` exits 0;
  - it has a `tools` and a `repo` component, and no component `models`;
  - the answer named the sample command before running it and gave the silent-success warning, because `node --test` exits 0 on the sample ID;
  - no Bash call was denied (check the transcript), so a failure is not a permission problem;
  - `git status --porcelain` lists only `bobbin.yaml`.
- [ ] 5.2 Second and third headless runs in fresh copies of the same scratch repo:
  - **Decline.** The prompt declines the proposal. Confirm that `bobbin.yaml` does not exist and `git status --porcelain` is empty.
  - **Existing config.** Commit a `bobbin.yaml` with a comment line, a `notes` text and the `tools` and `repo` components. Add a second node:test project `lib/`. The prompt approves in advance. Confirm:
    - `git diff bobbin.yaml` shows only added lines, all in one `lib` component block, and `full:` is unchanged;
    - the comment and `notes` are unchanged;
    - `validate` exits 0.

  Record in `docs/design.md` §18 what the three runs showed and the Claude Code version.
