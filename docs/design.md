# Bobbin design: a Claude Code plugin for spec-driven work

**Status:** Draft v4
**Date:** 2026-12-16
**Replaces:** Draft v3 (2026-11-20), which used Beads as ticket store and a separate `bobbin-plan.yaml`. Earlier drafts had a CLI, runner and server.
**Specs:** `openspec/specs/` holds the requirements. This document explains the idea and the reasons behind it.

## 1. Idea

Bobbin is a lightweight Claude Code plugin that wraps OpenSpec and adds stricter rules, retries and fallback to a stronger model. It is made of skills, one worker subagent, four commands and three hooks.

- Easy to install: one install script per platform prepares the machine and installs the plugin.
- Easy to set up: `/bobbin:setup` runs inside Claude and does the work, including writing `bobbin.yaml`.
- No own CLI, runner, server, daemon, ticket store or state file.
- **The OpenSpec change is the plan.** Each `##` group of the change's `tasks.md` is one story. Ticked checkboxes are the progress. Git holds the history.
- Bobbin handles **one change per Claude Code session**, started with `/bobbin:run <change>` from a session you already have open.
- Each story is built by a worker in its **own worktree** and merges to the epic branch only when green.
- Workers can run **in parallel**. Merging is serialized, and the epic branch is frozen while it is red.
- The conductor is the session itself, so it can talk to you when something is off.
- **Numbers come from Claude Code.** It already records every session and subagent with model and token usage. `/bobbin:report` reads them.

Bobbin relies on agents following instructions. Hooks add a few hard guards. They run inside the agent's session, so they are guards, not a security boundary. Workers must keep a shell and file tools to do their work, so some gaps stay open on purpose: git through the `PowerShell` tool, git run through scripts or disguised commands, and what an allowed MCP tool does (§18). The boundary is the conductor's diff and path check before each merge. Bobbin is for projects on your own machine, under your own account.

## 2. Scope

**In scope**
- Spec authoring with OpenSpec, with a rule that makes `tasks.md` groups into stories.
- Preparing a change into bounded stories with allowed paths and dependencies.
- Parallel workers, one fresh subagent and one worktree per story.
- Tiered verification: narrow tagged tests while a worker iterates, wider tests before merge, the full suite on the epic branch.
- Serialized merging, an epic lock with fix stories, retries, escalation to a stronger model, dialogue with the human.
- A report with numbers per story and per run.
- Windows, macOS and Linux.

**Out of scope**
- Own CLI, background runner, unattended multi-change operation.
- Ticket store, database, own log or state file.
- Dedicated OS account, sandboxing.
- Non-Claude models.
- Own UI and notifications. The session is the channel.

## 3. Building blocks

| Block | Role |
|---|---|
| Claude Code | The session you work in; hosts the plugin; records transcripts used by the report |
| OpenSpec (`@fission-ai/openspec`) | Spec format and its skills (`/openspec-propose`, `/openspec-archive-change`, ...). Installed with `openspec init --tools claude`. Bobbin replaces only the apply step: `/bobbin:run` is used instead of `/openspec-apply-change`. |
| Git | Epic branch, one worktree per story, history of merged stories. On Windows, Git for Windows is required (Claude Code uses Git Bash). |
| Node.js | Already required by OpenSpec (22.20 or newer for current OpenSpec). Runs the hook scripts and the shared installer logic, so the plugin has no `.sh` or `.ps1` files. |
| Bobbin plugin | Skills, commands, `bobbin-worker` subagent, hooks |

The scripts in `plugin/scripts/` other than the hooks, such as `tier.js` and `stories.js`, are internal helpers for the conductor, not a command line for users.

### 3.1 Why no ticket store

Draft v3 used Beads for tickets, dependencies and states. It was dropped because the plan already holds the ticket graph, and Beads only added a runtime store with its own install, single-writer rules, custom statuses and an upstream to track. With the plan in `tasks.md` and the results in git, nothing else needs storing:

| Question | Answer from |
|---|---|
| Which stories exist? | The `##` groups in `tasks.md` |
| Is a story done? | All its checkboxes are ticked on the epic branch |
| Is a story running? | Its worktree exists |
| What happened? | Git history (one commit per story, `Story:` trailer) and Claude Code transcripts |

## 4. Installation and setup

Two steps: the installer prepares the machine once, `/bobbin:setup` prepares each repository.

**Prerequisites**

| Item | Version | Notes |
|---|---|---|
| Claude Code | current | Installed separately; the installer only checks it |
| Git | any recent | Git for Windows on Windows (Claude Code uses Git Bash) |
| Node.js | 22.20 or newer (LTS) | Required by OpenSpec and by Bobbin's hooks; the exact minimum is in `tested-versions.json` |
| npm | comes with Node.js | Installs OpenSpec |
| OpenSpec CLI | the tested version | `@fission-ai/openspec` |
| OpenSpec skills for Claude Code | same | Installed machine-wide by OpenSpec, not copied into each repo |
| Bobbin plugin | latest | Installed into Claude Code from the Bobbin marketplace |

**1. Installer (once per machine).** `install/install.ps1` on Windows, `install/install.sh` on macOS and Linux. Each is a small bootstrap that makes sure Git and Node.js exist (winget, brew, or apt-get/dnf), then hands over to one shared Node script, `install/install.js`, so the logic exists once for all platforms. It checks every prerequisite, installs what is missing after asking (or with `--yes`), runs only `claude plugin` commands: `claude plugin marketplace add <clone>` and `claude plugin install bobbin@bobbin` (the repository root holds the marketplace file `.claude-plugin/marketplace.json`, marketplace and plugin both named `bobbin`), and ends with a loud summary of anything still missing, with the command that fixes it and a non-zero exit code. `--check` only reports. It does not install Claude Code itself, and it lists optional companions (other plugins Bobbin can use) without requiring or installing them. The first companion is the memsearch plugin (`memsearch@memsearch-plugins`), which keeps memory across sessions and changes; the summary shows the two commands that install it. The second companion is Compound Engineering (`compound-engineering@compound-engineering-plugin`). Bobbin does not depend on it; see [docs/examples/compound-engineering.md](examples/compound-engineering.md). The installer lives in `install/`, outside the plugin, which is why the plugin itself still has no shell scripts.

**2. `/bobbin:setup` (once per repository).** It:
   - checks the machine prerequisites and, if anything is missing, stops and points to the installer;
   - initializes OpenSpec for Claude Code if needed, keeping OpenSpec's skills machine-wide rather than copying them into the repo;
   - adds, after asking, a `tasks` rule to `openspec/config.yaml`, so `/openspec-propose` writes `tasks.md` groups in the story format (§6);
   - runs the `bobbin-scan` skill (§5.2) to propose `bobbin.yaml`, which you review;
   - shows the permission rules to add to your Claude Code settings, and does not write them: allow file edits under `.bobbin/worktrees/**`, `Bash(cd:*)`, `Bash(node:*)` and `Bash(git:*)`, and the commands named in `bobbin.yaml`. `Bash(git:*)` is broad on purpose: test runs showed workers stop on compound and unusual git commands, and the `worker-guard` hook already blocks every git write for workers, so the rule gives no new write access. Plugin subagents cannot set their own permission mode, and without these rules every worker tool call would prompt you, which defeats parallel workers. The same goes for the MCP servers workers may use (the `mcp` list in `bobbin.yaml`): you add the permission rules. The same goes for skills: you add a `Skill(<name>)` rule for each name in `skills.worker` (so workers are not prompted) and in `skills.planning` (so the planning step is not prompted). Claude Code may also deny a worker's `Skill` call without an allow rule, and setup cannot read skill names from the free text of notes, so setup reminds you to add a `Skill(<name>)` rule for each skill that a note names. Which MCP servers exist comes from the session's own `mcp__<server>__<tool>` tool names, not from config files. Bobbin never edits Claude Code settings.
   - The checks and rule lists come from the script `plugin/scripts/setup.js`; the `/bobbin:setup` command runs it and does the edits.

`/bobbin:setup` is safe to run again. It reports what is already in place.

### 4.1 The `.bobbin/` folder

Bobbin keeps its scratch data in `.bobbin/` in the repo root: story worktrees under `.bobbin/worktrees/`, epic worktrees under `.bobbin/epics/`, the verify gate's retry counters under `.bobbin/gate/`, and the planning step's copy of `tasks.md` under `.bobbin/planning/` (§6). **The folder must be ignored by git.** Bobbin never edits your `.gitignore`. Instead it writes `.bobbin/.gitignore` containing `*` when it creates the folder, the same way tools like pytest keep their cache folders out of git. Nothing in `.bobbin/` is needed to know the state of a run; deleting it between runs loses only scratch data.

## 5. `bobbin.yaml`

### 5.1 Format

One YAML file in the repo root. Hooks and agents read the same file. Free-text guidance for the agents goes in `notes` fields, so one format holds both the data and the guidance.

```yaml
notes:                           # free text or a pointer; roles: overall, worker, conductor
  overall: "Plain Node.js, no npm dependencies."   # every agent
  worker: |                      # the workers only
    When a test fails and the cause is not clear, use the skill my-plugin:debug.
  conductor:                     # the conductor only; a pointer to a longer file
    file: docs/prompts/conductor.md

test_tagging: |
  Every test a story adds or changes must carry the change name as a tag.
  .NET: [Trait("epic", "add-upload")]. Vitest and Jest: start the test name with "@add-upload ".
  pytest: @pytest.mark.add_upload (the change name with non-alphanumerics replaced by "_").

components:
  core:
    notes: "Domain code. No dependencies on api or web."
    models: { worker: opus }     # complex component: start on the stronger model
    paths: ["src/Core/**", "test/Core/**"]
    tests: ["test/Core/**"]
    story:                       # tier 1: runs in the story worktree, {change} is the change name
      - { name: test, cmd: ["dotnet", "test", "test/Core", "--nologo", "--filter", "epic={change}"] }
    component:                   # tier 2: runs before merge, on the story rebased on the epic tip
      - { name: build, cmd: ["dotnet", "build", "src/Core", "--nologo"] }
      - { name: test,  cmd: ["dotnet", "test", "test/Core", "--nologo"] }
  api:
    paths: ["src/Api/**", "test/Api/**"]
    tests: ["test/Api/**"]
    depends_on: [core]
    story:
      - { name: test, cmd: ["dotnet", "test", "test/Api", "--nologo", "--filter", "epic={change}"] }
    component:
      - { name: test, cmd: ["dotnet", "test", "test/Api", "--nologo"] }
  web:
    paths: ["web/**"]
    tests: ["web/**/*.test.ts"]
    story:
      - { name: test, cmd: ["npm", "test", "--prefix", "web", "--", "-t", "@{change}( |$)"], windows: ["npm.cmd", "test", "--prefix", "web", "--", "-t", "@{change}( |$)"] }
    component:
      - { name: test, cmd: ["npm", "test", "--prefix", "web"], windows: ["npm.cmd", "test", "--prefix", "web"] }
  repo:                          # root files; no verification steps
    paths: ["*", ".github/**", "docs/**"]
    tests: none                  # docs and config have no tests of their own
    models: { worker: haiku }    # simple component: docs and config
full:                            # tier 3: integration, UI and end-to-end; runs on the epic branch after every merge
  - { name: all, cmd: ["dotnet", "test", "--nologo"], timeout_minutes: 30 }
  - { name: web, cmd: ["npm", "test", "--prefix", "web"], windows: ["npm.cmd", "test", "--prefix", "web"] }
retries: { worker: 2, escalator: 1, max_failed_verifications: 3 }
models: { worker: sonnet, escalator: opus, fixer: opus }
parallel: { max_workers: 3 }
mcp: [context7, github/get_file_contents]   # MCP tools workers may call; default: none
skills:                    # optional; without it workers may call any skill except bobbin:
  worker: [db-migration]   # optional limit: workers may call only these; [] means none; the guard enforces it
  planning: []             # skills the planning step may call; a hint, not enforced
```

Rules:
- Verify commands are argument arrays, run without a shell. A `windows` or `macos` key overrides the default. Paths use `/`.
- `{change}` is the change name (the story ID up to the first `.`; a single-story change has no `.`, so it is the whole ID), `{change_safe}` the same with every non-alphanumeric character replaced by `_`, for runners that need identifiers (pytest). Tests carry the change tag, so a story step selects every test of the change so far. `{id}` (the story ID) and `{id_safe}` stay valid but are optional: use them only for a filter that really needs the story. Name-pattern filters (`-t`, `--test-name-pattern`) are regular expressions, so avoid `[` `]` around the tag; use `@{change}( |$)`, which does not match `@add-upload-v2`. Change names hold only lowercase letters, digits and `-`, so they need no escaping.
- Every verify step has `timeout_minutes` (default 10). A step that exceeds it counts as failed. Long suites (tier 3) set a larger value, and the conductor runs them in the background.
- A component's `component` steps also run when a component it depends on changes. Tier 1 runs only the components that own a changed file.
- **Every component declares its tests**: `tests` is a list of test globs, or `tests: none` for a part without tests of its own, such as docs or root config. Validation fails when `tests` is left out or empty, so a component with test steps can never lack the globs the zero-test guard needs. Stories in a `tests: none` component need no tagged test.
- **Models per component.** Top-level `models` set the worker, escalator and fixer models for the whole repo. A component can override any of them with its own `models`, so complex parts of a monorepo start on a stronger model and simple parts on a cheaper one. A story uses the models of the components its `Paths` fall in; when they differ, the strongest wins. Fix stories use the top-level `fixer`. Values are Claude Code model aliases, which the plugin ranks from weakest to strongest. Validation warns when a component's escalator is not stronger than its worker, because escalation would then only retry. `bobbin-scan` does not guess component models; you add them.
- `test_tagging` is either a small free text or a pointer `{ file: <path> }`, on the top level and per component. It is read by the agents, never parsed.
- **Notes.** The top-level `notes` has three roles: `overall` (every agent: planning, conductor and workers), `worker` (the workers, and the escalator and fixer) and `conductor` (the conductor only). Each role is a free text or a pointer `{ file: <path> }`. The short form `notes: "text"` or `notes: { file: ... }` means `overall`. A map with the key `file` is a pointer; any other map is a map of roles, and an unknown role, `file` next to a role, or an empty map fails validation. A component's `notes` stays a text or a pointer, has no roles, and goes to the workers of that component. A worker brief shows overall, worker, then component notes; the conductor gets overall and conductor notes as `conductorNotes` (§8). A note may name a skill or a file, such as "use the skill my-plugin:debug"; Bobbin does not parse the text. A note is guidance and not a guard, and it does not lift Bobbin's rules: no git writes, no files outside the paths, no removed checks. Anything that must pass belongs in the verify steps. Everything else in the file is read by the hooks and the conductor. Secrets never go in this file.
- **MCP for workers.** `mcp` is a top-level list. An entry is a server name (`context7`), which allows every tool of that server, or `<server>/<tool>` (`github/get_file_contents`), which allows one tool. The server name is the one in Claude Code's tool names `mcp__<server>__<tool>`. One list applies to every worker; there are no per-component lists, and a component's `mcp` only gives a warning. Without `mcp`, workers get no MCP tools. Validation rejects a value that is not a list and full tool names (`mcp__github__get_issue`; it suggests `github/get_issue`).
- **Skills.** `skills` is a top-level map with two lists of exact skill names, `worker` and `planning`, for example `db-migration` or `my-plugin:api-style`. The `worker` list is an opt-in limit. Without a `worker` list (no `skills`, or only `skills.planning`) a worker may call any skill except `bobbin:` skills; the notes say which skills to use. `skills: { worker: [a] }` limits the workers to `a`. `skills: { worker: [] }` allows no skill. A `skills` map with an empty `worker:` key is a validation error, so that commenting out every entry does not silently remove the limit; write `[]` for none or remove the key for no limit. `bobbin:` skills can never be listed or called. The `worker` list is enforced by `worker-guard`, which still blocks a call with no skill name or an unreadable config. A note that names a skill the list does not hold is blocked, and the guard's message names `skills.worker`. The `planning` list is not enforced, because planning runs in the main session. Without it, the planning step may call the skills that the overall notes name, and no others; with it, only the listed skills. Planning never follows the `worker` or `conductor` notes. A component's `skills` only gives a warning. The risk: a worker can call a skill that nobody named, and a skill that runs in its own subagent is not checked by the guard. Without a list this known gap is wider, so a repository with many plugins should set `skills.worker` (see the README). For an example, see `docs/examples/compound-engineering.md`.
- The human owns `bobbin.yaml`. Agents propose changes in chat; they do not edit it. The one exception is the `bobbin-scan` skill (§5.2), which may write the file, and only after you approve what it shows.
- **Defaults** for missing values: `retries: { worker: 2, escalator: 1, max_failed_verifications: 3 }`, `models: { worker: sonnet, escalator: opus, fixer: opus }`, `parallel: { max_workers: 3 }`, and `timeout_minutes: 10` per step. Limits are whole numbers of at least 1, except `retries.escalator`, which may be 0 (no escalation).
- **Validation.** `plugin/lib/validate-config.js` checks the file. `checkConfig(repoRoot)` loads `bobbin.yaml`, lists tracked files with `git ls-files` and returns `{ ok, errors, warnings, config }`, where every problem has a `code`, a plain-language `message` and a `where`, and `config` has the defaults and each component's effective `models` filled in. `validateConfig(data, { trackedFiles, fileExists, models })` is the same check without I/O; `trackedFiles: null` skips the ownership check. Errors: missing file (run `/bobbin:setup`), YAML errors with the line, a tracked file in no component, a component without `tests` globs or `tests: none`, unknown or cyclic `depends_on`, paths that are absolute, use `\` or `..`, or use braces or `[ ]` (globs support only `*`, `**` and `?`), steps whose `cmd`, `windows` or `macos` is not an argument array, placeholders other than `{change}`, `{change_safe}`, `{id}` and `{id_safe}`, bad limits or timeouts, unknown model aliases or roles, and `notes`/`test_tagging` pointers to missing files. Warnings: unknown keys (including settings that were removed, such as the old full-run interval under `parallel`), a weak escalator, and `{id}` outside `story` steps.

### 5.2 `bobbin-scan` skill

Writes or updates `bobbin.yaml`. It is a skill, not an agent, so it runs in the main session and can ask you questions. All detection and checks go through one script, `plugin/scripts/scan.js` (logic in `plugin/lib/scan.js`), so one permission rule `Bash(node:*)` covers the skill. The skill writes the file itself, and only after you approve (SKILL.md steps 6 and 7).

**Script subcommands** (SKILL.md "Script calls"; tests `@scan.script`, `@scan.skill every script call is node scan.js with a known subcommand`):
- `detect` prints `{ ok, projects, proposal, questions, existing }` and changes nothing. It also finds an untracked new project. With an existing `bobbin.yaml`, `existing.componentsStyle` is `block` when `components:` stands alone on its line (a comment may follow), and `flow` for anything else (`@scan-merged-validate.script componentsStyle: block and flow cases`).
- `try '<step JSON>'` runs one story step with the sample ID `bobbin-scan.sample` and prints the exit code, a tail of the output and `zeroMatchCode` (pytest exit 5 and Microsoft.Testing.Platform exit 8 are the documented zero-tests codes). A step that exits non-zero is still reported with exit 0 of the script; a program that cannot start exits 2.
- `validate` checks the `bobbin.yaml` on disk, and `validate --file <path>` checks proposed YAML in a scratch file; the skill writes it to `.bobbin/scan/bobbin.yaml` with the Write tool. The path must be inside `.bobbin/`; any other path exits 2. `validate --file` creates `.bobbin/.gitignore` when it is missing, so git ignores the scratch file; it writes nothing else. Both forms use `plugin/lib/validate-config.js`, and a validation error exits 1 (`@scan.script Proposal validated from a file: unowned file exits 1 and nothing is written`).

**Detection rules** (`@scan.detect`):
- Markers are `*.sln`, `*.csproj`, `package.json`, `pyproject.toml` and `go.mod`. A root `package.json` with `workspaces` is not a project. Two projects with the same name get their folder name added.
- One component per project. A .NET test project joins the project it references; one with several references raises `test-project-ambiguous`. A project reference, a workspace dependency or a Go `replace` with a local path becomes `depends_on`. A `.sln` gives a `full` step.
- Every tracked file gets an owner: leftover root files go to a `repo` component with `tests: none`. A project in the repo root owns its folders.
- With an existing `bobbin.yaml`, only new projects give new components; when there are none, there is nothing to propose.
- The proposal passes the validator without any of the tools installed. On Windows the npm steps use `npm.cmd`.

**Story filter per framework** (`@scan.detect`):

| Framework | Tag in the test | Story step filter |
|---|---|---|
| xUnit | `[Trait("epic", "add-upload")]` | `dotnet test <project> --nologo --filter epic={change}` |
| NUnit, MSTest | `[Category("add-upload")]` / `[TestCategory("add-upload")]` | `--filter TestCategory={change}` |
| Microsoft.Testing.Platform | `[Trait("epic", "add-upload")]` | `--filter-trait epic={change}` |
| Vitest, Jest | name starts with `@add-upload ` | `npm test -- -t "@{change}( \|$)"` |
| `node --test` | name starts with `@add-upload ` | `--test-name-pattern "@{change}( \|$)"` |
| pytest | `@pytest.mark.add_upload` | `python -m pytest -m {change_safe}` |
| Go | subtest `t.Run("add-upload", ...)` | `go test ./... -run '/^{change}$'` |

Register the pytest marker or accept the warning. The Go form makes each tagged test one level deeper; a repository may pick another form and write its own filter.

**Question kinds** (`questions`, asked one at a time, never guessed):
- `test-command`: two test scripts in a `package.json`; which one is the test command.
- `test-project-ambiguous`: a test project references several projects.
- `unknown-framework`: a tests folder without a known framework.
- `untaggable`: an unknown framework, so no story step and the tests cannot be tagged; how to handle them.
- `no-tests-found`: a known framework without test files; where the tests are.

**Sample run** (SKILL.md step 3): before running anything the skill names the real test command it will run. It decides the verdict from the exit code only. Exit 0 means the filter matched nothing and the runner still succeeded, so it warns that the verify gate relies on its own check of the story's test files. `zeroMatchCode: true` means the runner reports it itself. Any other code or a start error is a real problem, and the skill asks how to change the filter. You can skip the run, and the filter is then recorded as unchecked.

**Updates are text-only** (SKILL.md "Writing the file"):
- A new file starts with the comment `# Proposed by bobbin-scan; owned by you. Edit freely.`.
- An existing file is changed with a text edit only, never by loading and dumping the YAML, so comments, `notes` and values stay.
- Before it shows an addition, the skill validates the merged text: the existing file with the new component blocks inserted at the end of `components:` (SKILL.md step 4). The proposal alone can give a false error (it depends on a component that only the file has) or miss a real one (a dependency cycle through an existing component).
- `existing.componentsStyle` from `detect` decides what happens after you approve. For `block`, the skill inserts exactly the validated blocks at the same place. For `flow`, it does not edit the file; it shows the blocks and asks you to paste them. It says so right after `detect`.
- A tag note for a new framework goes into the new component's own `test_tagging`. The skill never writes to `full:`; for an existing file it only names the step in chat.
- After writing it runs `validate`; on failure it shows the errors and does not change the file again on its own.
- It does not guess component `models`; it adds them only when you ask.

## 6. Stories in `tasks.md`

Each `##` group of a change's `tasks.md` is one story. Directly under the heading it has a few plain lines; the checkboxes are the work:

```markdown
## 2. Upload parser
Story: parser
Paths: src/Upload/**, test/Upload/**
Depends: model
Acceptance: rejects files over the size limit with a clear error

- [ ] 2.1 Parse multipart uploads into UploadRequest; verify with unit tests for one and many files
- [ ] 2.2 Enforce the size limit from config; verify with a test at the limit and one above it
```

- `Story` is a key unique in the change (lowercase, digits, hyphens). The **story ID** is `<change>.<key>`, for example `add-upload.parser`. The story ID stays in commit trailers, branches, worktrees, result blocks and reports.
- **Tests carry the change tag, not the story ID.** Every test a story adds or changes is tagged with the change name (`add-upload`), the story ID up to the first `.`. Tagged tests outlive the change, and the change tag stays meaningful after the stories are gone. A tag counts only when it sits directly after `@`, a quote or `mark.`, and is not followed by a letter, digit, `_`, `-` or `.`: `add-upload` matches `@add-upload parses`, `"add-upload"` and `mark.add_upload`, but not `@add-upload-v2` or the old form `@add-upload.parser`. When a story changes a test that already carries another change's tag, it adds its own tag next to the old one (`@hooks @add-upload gate ...`). Free categories (`area:billing`, `slow`) stay the repository's own convention. Repositories that tagged with the story ID: see the migration note in the quick start.
- **Small changes stay small.** When `tasks.md` has only one group, the `Story` line can be left out: the change is one story and its ID is the change name (`fix-login`). Only `Paths` is required. A large change keeps one shared proposal and design and splits into several stories that can run in parallel. One story per change was considered as a rule and rejected: it repeats the proposal for every piece, scatters a feature's reasons, and moves ordering and parallelism between changes, where OpenSpec has no dependencies.
- `Paths` are the only files the story may touch. Each must lie inside a component of `bobbin.yaml`.
- `Depends` lists stories whose results this one needs. `Acceptance` is optional.
- OpenSpec ignores these lines and counts the checkboxes as usual.

A shared validator checks the format: required lines, unique keys, known dependencies, no cycles, paths inside components, no checkbox outside a group. The planning step, the conductor and the hooks all use it.

The validator is `plugin/lib/validate-stories.js`. `checkChange(repoRoot, change)` reads `openspec/changes/<change>/tasks.md`, validates `bobbin.yaml` first (and reports its errors instead of guessing at paths), and returns `{ ok, errors, warnings, stories, config }`. `validateStories(parsed, { components })` is the same check on the output of `parseStories` without I/O. Its error codes: `no-stories`, `checkbox-outside-group`, `missing-paths` (also an empty `Paths:`), `missing-story` (several groups, one without a key), `bad-key`, `duplicate-key`, `unknown-depends`, `story-cycle`, `bad-story-path` (absolute, `\`, `..` or unsupported glob) and `path-outside-components`. A glob path counts as inside a component when a sample path built from it (each wildcard replaced by `x`, so `src/Upload/**` becomes `src/Upload/x`) matches one of the component's globs; this catches plans aimed at areas no component owns, and the conductor's diff check before merging catches the rest.

**Who writes the stories.** Normally `/openspec-propose` does, guided by the `tasks` rule that setup adds to `openspec/config.yaml`. There is no plan command. When `/bobbin:run` finds stories missing or invalid (a change written without the rule, or someone else's), it lists the problems and offers a **planning step**: it reads the proposal, spec deltas, design, `tasks.md` and `bobbin.yaml` and edits `tasks.md` only. It adds story lines, splits groups too large for one worker attempt, and orders groups by dependency. It keeps every task line, changes no code and does not commit. The run then shows the `git diff`, asks you to review and commit, and starts from that commit.

**The stories script** (`plugin/scripts/stories.js`, logic in `plugin/lib/validate-stories.js`) gives the planning step and the conductor one JSON line on stdout. It takes the change name only:
- `node stories.js check <change>` runs the validator and prints `ok`, `change`, `config` (`ok` or `invalid`), `errors`, `warnings`, `stories` (each with `id`, `key`, `heading`, `paths`, `depends`, `tasks`, `done`), `uncommitted` (files of the change folder that differ from the last commit) and `kept` (see below). When `bobbin.yaml` is invalid, `config` is `invalid`, the config errors are listed and `stories` is empty.
- `node stories.js snapshot <change>` copies `tasks.md` to `.bobbin/planning/<change>/tasks.md`. An existing copy is kept, not overwritten, and the answer says `existing: true`, so an interrupted planning step keeps its original. `snapshot <change> --remove` deletes the copy and succeeds when there is none.
- Exit code 0 means everything passed, 1 problems were found, 2 the check cannot run: bad arguments, an unknown change, no `tasks.md`, or no git repository. Then it prints `{"ok": false, "error": "..."}`.

**Kept lines.** While the copy exists, `check` compares it with the current `tasks.md` and reports `kept: { ok, missing, added }`; without a copy `kept` is null. The compared lines are all lines except blank ones, `#` and `##` headings, and `Story`, `Paths`, `Depends` and `Acceptance` lines. Checkbox lines are compared by tick and text without their number, with indentation ignored, so renumbering and moving a task to another group pass. It is a multiset: a line that was there twice must still be there twice. A `missing` line (reworded, unticked, dropped, including indented verify text) makes the check fail. An `added` line, such as a note explaining a split, is listed and does not fail.

**The copy** lives only while a planning step runs. The skill removes it after `check` passes with the kept lines intact, or when you decline the fix. If the lines do not match it stays at `.bobbin/planning/<change>/tasks.md`, the skill names the missing lines, and `snapshot <change> --remove` discards it. The folder `.bobbin/planning/` stays, empty.

The planning skill goes: check; stop when valid, or list the problems and ask; snapshot; read the change and `bobbin.yaml`; rewrite `tasks.md` (story lines, splits, dependencies, order, `Acceptance` where a spec scenario states it); recheck up to three rounds; remove the copy; show the `git diff` for you to review and commit. It edits only `tasks.md`, never `bobbin.yaml`; for files no component owns it proposes a component in chat and the check keeps reporting `path-outside-components` until you add it.

A separate `/bobbin:plan` command was dropped: with the setup rule writing stories and the validator checking them, what was left of it fits into the run as a step you approve.

## 7. Plugin contents

| Part | Type | Function |
|---|---|---|
| `/bobbin:setup` | Command; script `plugin/scripts/setup.js` | Install check and repo setup (§4) |
| `bobbin-scan` | Skill | Writes and updates `bobbin.yaml` (§5.2); script `plugin/scripts/scan.js` |
| planning | Skill | Used by `/bobbin:run` when stories are missing or invalid: turns `tasks.md` groups into valid stories, checking and copying with `plugin/scripts/stories.js` (§6) |
| `/bobbin:go [change \| file \| text]` | Command; script `plugin/scripts/go.js` | Guided flow: does the next step of a change, from proposal to archive (§8.2) |
| `/bobbin:run <change>` | Command + skill | Conductor: works through the change (§8 to §11, §13) |
| `/bobbin:report <change>` | Command | Progress and numbers from `tasks.md`, git and transcripts (§14) |
| `bobbin-worker` | Subagent | Implements one story in its worktree. Inherits the session's tools, including MCP tools; `disallowedTools` removes `Agent`, `WebFetch`, `WebSearch` and `NotebookEdit`, and `worker-guard` limits MCP calls to the `mcp` list and, when `skills.worker` is set, skill calls to that list (without it, any skill except `bobbin:` skills). Gets the overall, worker and component notes in its brief. Also used, with another prompt and model, as escalator and fixer. Reports `done`, `blocked` or `failed` with a reason. |
| `verify-gate` | Hook, `SubagentStop` | For `RESULT: done`, runs the `story` steps. Blocks the worker until they pass or its failed-verification budget is used. Registered with a 3600-second hook time limit, because Claude Code's default would cut off a normal test run; each step still stops at its own `timeout_minutes`. |
| `worker-guard` | Hook, `PreToolUse` on `Bash`, `mcp__.*` and `Skill` | For worker subagents only: an allow-list. MCP calls pass only for servers or tools in the `mcp` list of `bobbin.yaml` (main checkout); this check fails closed, the git check fails open. Skill calls: a `bobbin:` skill is always blocked, and so is a call with no skill name or when `bobbin.yaml` cannot be read (fails closed). Then, without a `skills.worker` list, every other skill passes; with a list, only its names pass, and `[]` passes none. A skill that runs in its own subagent has another `agent_type`, so the guard does not check what that subagent does. Git: Read-only git (`status`, `diff`, `log`, `show`, `blame`, `grep`, `ls-files`, `rev-parse`, ...), `git restore`, `git checkout -- <files>` and branch listing pass; every other git command is blocked, as are `-c`, `--config-env` and `--exec-path=<dir>`, which can start other programs, and a subcommand the guard cannot read (`git $CMD`). An allow-list fails closed when git gains a new write command. |
| `archive-gate` | Hook, `UserPromptSubmit` | Blocks `/openspec-archive-change <change>` (and `/opsx:archive`) until the run is finished and merged. Every change is a Bobbin change: it is blocked when it has no `tasks.md` ("not planned yet"), when `tasks.md` fails the story format check, when a story is unticked in the checkout where you type the prompt, when a worktree `.bobbin/worktrees/<change>` or `<change>.*` is left over (stories and fix stories), and when `bobbin/<change>` exists and is not merged into your branch. An epic branch merged by squash is not an ancestor of your branch, so the message says to remove the epic worktree (`git worktree remove .bobbin/epics/<change>`) and delete the branch (`git branch -D bobbin/<change>`). A prompt without a change name checks the only active change; with several it is blocked and asks for a name with the command you typed. The hook sees only typed prompts: an archive the model starts itself (the skill, or `openspec archive`) is not checked. |

The conductor is the main session itself, following the run skill. It must be the main session so it can talk to you; a subagent cannot ask you anything.

There is no scope hook. Each story's allowed paths are in `tasks.md`, the worker is told to stay inside them, and the conductor checks `git diff` against them before it merges.

**How the hooks identify a worker.** Plugin hooks also fire inside subagents. Hook input carries `agent_id` and `agent_type` when the call comes from a subagent; for the worker, `agent_type` is `bobbin:bobbin-worker`. The hooks apply their rules only then, so the conductor is never blocked. Hooks cannot be defined in a plugin subagent's frontmatter, so they live in the plugin's `hooks/hooks.json`.

**Worker working directory.** A subagent starts in the main session's directory, and `cd` does not persist between tool calls. The conductor creates the worktree itself (the built-in `isolation: worktree` branches from the default branch, not from the epic tip) and gives the worker the absolute path. The worker uses absolute paths and `cd <worktree> && ...` within a single Bash call. Because the hook's `cwd` is therefore not the worktree, `verify-gate` finds the story ID from the worker's final result block (`STORY: <id>`), and the worktree path follows from `.bobbin/worktrees/<story-id>`.

## 8. Workflow

These are the steps by hand. `/bobbin:go` can drive them for you (§8.2).

1. **Author.** `/openspec-propose` with Claude, as usual.
2. **Commit** the change folder.
3. **Run.** `/bobbin:run <change>` in any Claude Code session in the repo.
   - **Start.** The conductor validates `bobbin.yaml` and the stories and requires the change folder to be committed, so the run works from a plan recorded in git. If the stories are missing or invalid, it offers the planning step (§6) and continues after you commit its edit. It creates branch `bobbin/<change>` from the current commit if it does not exist, and checks it out in `.bobbin/epics/<change>`. `epic.js start` returns `conductorNotes`, the overall note and then the conductor note (empty without notes). The conductor opens the files they point to, follows them for the whole run, and does what they ask before it reports the branch as ready. Notes add steps; they never remove a check, a merge rule or a question to you. A skill a note names does not lift the rules, a missing skill is reported and the run continues, and its findings are shown to you and do not count as a failed attempt.
   - **Dispatch.** It starts workers for stories that are not done, whose `Depends` are done, and whose paths do not overlap with a running story, up to the worker limit (§8.1). For each story it creates branch `bobbin-story/<story-id>` from the epic tip in worktree `.bobbin/worktrees/<story-id>` (not nested under the epic branch name, which git does not allow) and starts `bobbin-worker` with the story text, the paths, the notes, the tagging instruction with the story ID, and notes from earlier failures.
   - **Work.** The worker implements the story, adds tagged tests, and runs the `story` steps. `verify-gate` runs them again when the worker tries to finish.
   - **Integrate.** Finished stories wait in the merge queue. The conductor integrates one story at a time (§10).
   - Only the conductor commits, merges and edits `tasks.md`.
   - **The epic script.** Every git and `tasks.md` step goes through `node "${CLAUDE_PLUGIN_ROOT}/scripts/epic.js"`; the conductor runs no git write command itself. It takes change and story IDs only, never paths, prints one JSON line and keeps no state between calls. Exit 0 is ok, 1 a reported problem (invalid stories, conflict, path violation, ...), 2 an error with nothing changed (bad arguments, a story that is not one of the change, no repository). Subcommands: `start <change> [--hint sequential|<n>]`, `ready <change> [--running a,b] [--held a,b] [--limit <n>]`, `prepare|integrate|merge|discard <story-id> --change <change>`, `commit-plan <change>` and `cleanup <change> [--dry-run] [--force]`. `cleanup` removes the change's epic worktree and branch, story worktrees and branches, and gate files, and needs `--force` unless the epic branch is absent or merged into the current branch, no story worktree is left and no task is unticked; a squash-merged epic needs `--force`, after the human confirms. Configuration is always read from the main checkout (`start` runs the full check with ownership). Stories come from `tasks.md` in the epic worktree, and before the epic exists from the committed `tasks.md` of the main checkout. Fix stories `<change>.fix-<n>` are accepted wherever a story ID is. `ready` returns `dispatch` and `waiting` with a reason (`depends`, `overlap`, `blocked-by-held`, `limit`); two stories overlap when a pair of their paths nests, is equal or covers a file (`glob.overlaps`), and a story with a worktree still blocks its overlapping neighbours. `prepare` refuses with exit 1 when the worktree exists, so a retry calls `discard` first. Gate count files are matched by their `story` field: `prepare` removes the ones of that story, `integrate` reads them.
4. **Full run.** After every merge the conductor runs the `full` steps (integration, UI and end-to-end tests) on the epic branch (§9). While they run the epic is busy: nothing merges and no new worker starts, so heavy suites do not compete with new work. Workers already running continue, and their finished stories wait in the queue.
5. **Review.** When all stories are done and the epic is green, the conductor tells you. You review the diff, open a PR from `bobbin/<change>` to your main branch, and merge.
6. **Report.** `/bobbin:report <change>` shows the numbers; `--save` stores them with the change.
7. **Archive.** `/openspec-archive-change <change>`. `archive-gate` allows it once the epic branch is merged (or never existed), every story is ticked and no story worktree is left.

### 8.1 How many workers

| You say | Effect |
|---|---|
| `/bobbin:run <change>` (default) | As many workers as there are ready, non-overlapping stories, up to the cap |
| `/bobbin:run <change> sequential` | One worker at a time |
| `/bobbin:run <change> 2` | At most 2 workers |

### 8.2 The guided flow: `/bobbin:go`

The steps above can be done by hand, or with one command. `/bobbin:go` works out where a change stands from OpenSpec, `tasks.md` and git. One call goes on step by step and asks you where it needs you. At the commit and review points it asks, goes on in the same call, and cleans up after the archive. It keeps no state, so it works the same in a fresh session or after a crash.

| The change is | `/bobbin:go` does |
|---|---|
| new (the argument is text or a file) | calls OpenSpec's propose skill with that source |
| proposed, stories missing or invalid | shows the problems and offers the planning step (§6) |
| uncommitted | shows the diff, asks you to commit, then continues here or stops for a fresh session (the run needs the room) |
| committed, stories not all done | starts or resumes `/bobbin:run <change>` |
| all done, epic branch not merged | says the epic is ready for review and asks whether you merged it. You merge |
| merged | offers `/bobbin:report <change> --save`, runs the archive gate's check itself (the hook sees only typed prompts), archives with OpenSpec's archive skill, removes the epic worktree and branch with `epic.js cleanup` and asks you to commit |

A step that does work (propose, planning, run, cleanup) runs at most once per call.

The go script (`plugin/scripts/go.js`) reads the state and prints the next step. The story check comes before the commit step. "All done" is read from `tasks.md` on the epic branch, and the archive check is the one of `archive-gate`.

It calls the existing skills and commands and copies none of their logic, so every gate applies unchanged. The first version takes typed text and local files as sources; for trackers such as Jira, use your own skill (§17). The spec is `guided-flow`.

`parallel.max_workers` in `bobbin.yaml` is the ceiling, default 3. Your hint can lower it for one run but not raise it. What limits the real number is the shape of the change: dependencies and path overlap. After a usage-limit warning the conductor drops to one worker and tells you.

## 9. Verification tiers

| Tier | Where | What | Who triggers it |
|---|---|---|---|
| 1. Story | Story worktree | Tests tagged with the change name (every test of the change so far) | Worker, and `verify-gate` when the worker finishes |
| 2. Component | Story worktree, rebased on the epic tip | All `component` steps of the changed components and the components that depend on them | Conductor, during integration |
| 3. Full | Epic worktree | `full` steps: integration, UI and end-to-end tests across components | Conductor, after every merge and when a run resumes; the epic is busy meanwhile (no merges, no new workers) |

**Zero-test guard.** Many runners exit 0 when a filter matches nothing. So the gate and the conductor also check that the story itself adds a line carrying the change tag to a file matching the component's `tests` globs. The change tag is shared by every story of the change, so the guard reads only the lines the story adds, not the whole file: the gate uses `git diff HEAD` of each changed test file (every line of an untracked file counts as added), the merge queue uses `git diff <epic tip> HEAD`. A story that edits a file an earlier story already tagged, without adding a tagged line, fails. Components with `tests: none` are skipped by this check; when a story touches only such components, its story steps alone decide. If not, the story fails with "no tagged tests for <change> (story <id>)". The `{change_safe}` form (`add_upload`) counts too, for runners such as pytest. Renaming a test so that only the tag moves can still pass; the guard catches forgotten tags, not cheating. Fix stories (§11) are exempt and run their `component` steps instead. The gate recognizes a fix story by its ID ending in `.fix-<n>`, so `fix-<n>` is reserved and should not be used as a story key in `tasks.md`.

**What the gate checks** (`plugin/lib/gate.js`, called by `hooks/verify-gate.js`):
- It reads `bobbin.yaml` from the main checkout, not the worktree, so a worker cannot loosen its own checks by editing its copy.
- The story's changed files are the worktree's uncommitted changes against `HEAD` plus untracked files git does not ignore. Workers never commit, so nothing else is needed.
- It runs only the components that own a changed file. A component that merely depends on one is left to tier 2 and the full run.
- A story whose components all have `tests: none` and no steps for its tier, such as a docs-only story, passes without checks. A `done` with no changed files is blocked, and the worker is told to report `RESULT: blocked` if there is nothing to change.
- Steps are run by `plugin/lib/steps.js`, which the conductor reuses for tiers 2 and 3. It runs argument arrays without a shell, and a timeout kills the whole process tree. On Windows a `.cmd` or `.bat` program runs through `cmd.exe /d /s /c` with quoted arguments, because Node refuses to start it otherwise. Arguments with `%` or `!` are refused there, because cmd expands them even inside quotes.
- Any unexpected error blocks the worker with the error, so a bug never lets an unverified `done` through.

**Changed components** come from `git diff` of the story against the epic tip, not from the plan.

**Flaky steps.** A failed tier 2 or tier 3 step is rerun once before it counts. The conductor tells you when a rerun passed.

**The tier script** (`plugin/scripts/tier.js`, logic in `plugin/lib/tiers.js`) runs tier 2 and tier 3 for the conductor. It is called with IDs only, never paths:
- `node tier.js component <story-id> --change <change>` runs tier 2 in `.bobbin/worktrees/<story-id>`. `node tier.js full <change>` runs tier 3 in `.bobbin/epics/<change>`. `--deadline-minutes <n>` changes the time limit. `--change` is needed because a single-story change has an ID without a `.`.
- Like the gate, it reads `bobbin.yaml` from the main checkout, so a story that edits the file changes nothing.
- Tier 2 runs the `component` steps of the components that own a changed file and of the components that directly depend on them. A component that depends on a dependent is left to tier 3.
- The changed files are the committed diff of the story worktree against the epic branch `bobbin/<change>`. A moved file counts on both sides, so both owners run, and a deleted file counts too.
- It reports an error and runs no step when the worktree is missing, when the story has uncommitted changes (the conductor commits the worker's work first), or when `bobbin/<change>` is not an ancestor of the story's `HEAD` ("not rebased").
- A failed step that started is rerun once; if the rerun passes, the step counts as passed and is listed under `flaky`. A step that could not start (missing program, refused `%` or `!` argument) is not rerun, because it would fail the same way. The first failure that remains stops the run.
- It stops itself 110 minutes after the run starts, under the 2-hour limit of a background Bash task. For tier 3 the 110 minutes start when it takes the full-run lock (see below), not when the script starts. A step that is stopped or not started because of this is reported with `cutOff: true`, and its processes are killed.
- It prints one JSON line on stdout: `tier`, `story`, `change`, `ok`, `error`, `cutOff`, `waiting`, `holder`, `components`, `files`, `steps` (each with `component`, `name`, `ok`, `code`, `attempts`, `flaky`), `failed` (with the output tail) and `flaky`. `waiting` is `true` only when tier 3 gave up waiting for the lock; `holder` then names the run that holds it (`change`, `pid`, `since`). Bad arguments and unexpected exceptions print `{"ok": false, "error": "..."}`. Exit code 0 means passed, 1 a failed or cut-off step, 2 an error with no step run, 3 waiting for the full-run lock (no step ran).

**The full-run lock.** Two conductor sessions in one clone each know only their own epic, so their full runs could start at the same time. Tier 3 therefore takes the lock `.bobbin/full.lock` in the main checkout before it runs a step, and releases it when it ends.
- The lock is a small JSON file with `pid`, `change`, `since` and `until` (the end of the holder's deadline plus 5 minutes). It is written to a temporary file and hard-linked into place, so it never exists half written.
- A holder is dead when its process is gone, when the time is past `until`, or when the file is damaged. The next run then takes the lock over. Two runs that find the same dead lock take it over one after the other, through a short-lived guard file, so one cannot remove the fresh lock of the other.
- When the lock is taken by a live run, tier 3 tries again every 5 seconds for `--wait-minutes <n>` (default 5). If the lock stays taken, it ends with `waiting: true`, the `holder` and exit code 3. The conductor then starts it again at once. Waiting is no failure and no attempt.
- The 110-minute deadline starts when the lock is taken. A wait of at most 5 minutes plus a 110-minute run stays under the 2-hour limit.
- A run removes the lock only when it still names its own `pid` and `since`. A run that is killed hard leaves the file; the takeover rule above frees it.
- Tier 2 and the verify-gate do not take the lock. Only the full run is queued.
- The conductor will start it with `node "${CLAUDE_PLUGIN_ROOT}/scripts/tier.js" ...` through Bash with `run_in_background: true` and a `timeout` of 7200000, wait for the completion notification, and parse the JSON line. No state file is written.

**Failed-verification budget.** The gate counts its failed checks per worker in `.bobbin/gate/<agent_id>.json`, independent of Claude Code's stop-retry flag. When the count reaches `max_failed_verifications`, it tells the worker to finish with `RESULT: failed` and then lets it go. The file stays, marked `exhausted`, and the conductor counts that as a failed attempt. The gate's verdict is final: if the worker ignores the instruction and still reports `RESULT: done`, the gate lets it stop (blocking forever would only burn tokens), but the conductor reads the file and counts the attempt as failed anyway. Every block counts, including a missing `STORY:` line, an invalid config or a missing worktree. A passing check deletes the file.

## 10. Merge queue

Workers never merge. The conductor integrates one finished story at a time:
1. Commit the worker's changes in the story worktree and rebase on the current epic tip. A conflict fails the attempt; it retries from the new tip.
2. Check the diff against the story's allowed paths, and for a tagged test in the components that have `tests` globs (`tests: none` components need none). A path violation stops and asks you.
3. Run tier 2. A failure counts as a failed attempt of that story.
4. Tick the story's checkboxes in `tasks.md` and fold the edit into the story's commit, with a `Story: <id>` trailer. Because this happens one story at a time, there are no conflicts, the tick reaches the epic branch together with the code, and a discarded story leaves nothing ticked.
5. Fast-forward the epic branch and remove the story worktree.
6. Run tier 3 (`full`) on the epic branch. Until it passes, nothing else merges and no new worker starts. If it fails after its rerun, the epic locks (§11).

The steps above are `epic.js integrate` (1 and 2) and `epic.js merge` (4 and 5); tier 2 runs between them. `integrate` runs these stages in order and stops at the first that fails with `ok: false, stage`: `budget` (the story's gate counter is exhausted), `empty` (nothing to commit and no commit ahead), `commit` (the conductor writes the message and passes it with `--message`, following the repository's own commit rules or Conventional Commits `<type>(<change>): <summary>` otherwise; the script adds the trailer `Story: <id>`; a message rejected by a `commit-msg` hook is rewritten once, not counted as an attempt, and after a second rejection the story is held and the human asked; skipped when the work is already committed), `conflict` (the rebase is aborted and the files are listed), `paths` (files outside the allowed paths) and `untagged` (no tagged test; fix stories skip it). A fix story's scope is every path owned by a component except `bobbin.yaml` and the change folder, so it cannot edit the plan or the configuration. `merge` requires the story to be exactly one commit ahead of the epic tip, ticks only its own checkboxes, amends, fast-forwards and removes the worktree and branch.

Because every story passes tier 2 on top of the current tip before it merges, the epic branch is green by construction. One integration at a time is the mutex. Your main checkout stays on whatever branch you were using.

**Retries and escalation.** After a failed attempt the conductor starts a fresh worktree and retries with the story's worker model up to `retries.worker` attempts, then `retries.escalator` attempts with the story's escalator model (both chosen per component, §5.1), passing on the failure notes. After that the story fails (§12). Attempt counts live in the session; a new session starts them again.

## 11. Epic lock

The epic branch can still turn red: a tier 3 failure, interactions tier 2 does not cover, a flaky test, or a manual change. Then, for the rest of the session:
1. The conductor locks the epic. No regular story merges. Running workers keep going, and their finished stories wait.
2. It starts a **fix story** `<change>.fix-<n>` with the top-level fixer model and the failing output. Fix stories exist only in the session, not in `tasks.md`, use the same worktrees and gates, and are the only stories allowed to merge while locked.
3. When the `full` steps are green again, it unlocks. Waiting stories are rebased on the new tip and go through tier 2 as usual.
4. If fixing fails after the retries, it asks you (§12).

**Fix-story attempts and numbering.** A fix story uses the `fixer` model for every attempt and skips the tagged-test check. Its number `<n>` is chosen by the conductor in the session, counting up from 1, and it is accepted by `prepare`, `integrate`, `merge` and `discard` like a story of `tasks.md`; it ticks no checkbox. Its attempts follow the retry counts of `retries` (§10) and are lost with the session.

The lock is not stored. A resumed run always runs tier 3 first, so a red branch is found again.

## 12. Failure and dialogue

The conductor does not decide silently when something goes wrong.

**A story fails after all attempts.** The conductor removes its worktree and asks you. Other stories continue unless they depend on it. Options:
- retry with a note from you;
- edit or split the story (the conductor changes `tasks.md` on the epic branch, shows the diff, commits after you approve);
- fix the spec and re-plan;
- skip it (it stays unticked; stories that depend on it stay blocked);
- stop the run.

**Other situations where the conductor stops and asks:**
- the worker reports `blocked`;
- Claude Code's permission mode refused an action the work needs. In auto mode, for example, the classifier can refuse a step it judges risky, such as starting a nested `claude -p` session for a headless check. The worker then reports `blocked` with the refusal. The conductor shows it and lets you choose: allow it, do it another way, or skip the story. Bobbin never changes permission settings to get past a refusal;
- a usage limit or session error interrupted the work;
- a worktree or the repo is in an unexpected state;
- the config is missing steps or a verify command does not exist;
- a story changed files outside its allowed paths;
- a tier 3 failure could not be fixed within the retries.

Each question says what happened, which story and stage, and the options with their effect.

### 12.1 Lessons learned

Bobbin keeps a short memo of what went wrong in a repository, so the same mistake does not cost another round. The memo is `openspec/lessons.md`: one committed file, about 30 lines, one line per lesson under a `## <topic>` heading, each ending with `(<change>, <date>)`. The planning skill reads it, and setup adds a rule to `rules.tasks` in `openspec/config.yaml` so OpenSpec's own skills read it too. Lessons are advice, not rules, and no hook or script checks them. The spec is `lessons-learned`.

**The conductor drafts, no agent.** It already holds the failure notes and your answers. A run with friction (failed attempts, escalations, ready or held stories with a problem, questions) gets a few drafted lines. Lessons about the repository only; a lesson about Bobbin itself is named in the summary and never written.

**Park first.** Every drafted line goes to the parked file `.bobbin/lessons/<change>.md` in the main checkout, through the epic script:

```
node epic.js lessons <change>                                  # list the parked lines and `owned`
node epic.js lessons <change> --park <text> --topic <topic>    # add one line
node epic.js lessons <change> --clear                          # remove the file
```

A parked line is `- [<topic>] <text> (<change>, <date>)`. `owned` says whether a component in `bobbin.yaml` owns `openspec/lessons.md`; a committed memo outside every component would stop the next run. `epic.js start` and `go.js` return the parked lines as `parkedLessons`.

**When the human is asked:**

| Moment | Interactive | Headless |
|---|---|---|
| Conductor step 1, parked lines exist | ask | leave parked |
| Conductor step 9, run had friction | draft, park, ask | draft, park, list in summary |
| Conductor "Stop" decision, run had friction | draft, park, ask | not reached |
| Headless stop at the first question | not reached | draft, park, list in summary |
| `/bobbin:go` archive step, parked lines exist | ask before the report and the archive | leave parked, say so |

The question is one `AskUserQuestion` item per line: "Add" or "Drop", and "Other" is the edit. Added lines go into `openspec/lessons.md` (a line that says the same thing is replaced, not doubled), the parked file is cleared, and you are asked to commit the memo. Above about 30 lines the conductor names the oldest candidates to remove.

**Cleanup.** `epic-cleanup.js` removes the parked file with the gate files (`removed.lessons`). It never blocks the cleanup or the archive: parked lines that nobody answered are lost, which is the "soft" choice.

**Setup.** `/bobbin:setup` checks the lessons rule by its first line and adds it with the same text edits as the story rules. It never edits `bobbin.yaml` for you.

## 13. Resuming and headless runs

`/bobbin:run <change>` is re-entrant. When the epic branch exists, it continues from it: ticked stories stay done, a leftover story worktree is inspected and reported before it is resumed or discarded, and tier 3 runs before anything merges.

**When the machine sleeps.** Bobbin keeps no state of its own: the epic branch, the ticked checkboxes and the worktrees are on disk, so sleep loses nothing. Two cases:

- *The session is still open after wake-up* (lid closed, then opened). Claude Code carries on. A request cut by the lost network is retried by Claude Code; if it still fails, the conductor treats it as a session error (§12) and asks. A test that ran across the sleep may time out and count as one failed attempt; the normal retries cover it.
- *The session is gone* (reboot, update, terminal closed). Start Claude Code again and run `/bobbin:run <change>` (or `/bobbin:go`). It continues as above. A story that was half done is reported and resumed or discarded, so at most that story's work is redone.

Not tested yet (§18). To avoid the interruption, keep the machine awake during a long run, for example with PowerToys Awake on Windows or `caffeinate -i claude` on macOS. Bobbin does not change power settings itself.

You can also run it headless (`claude -p "/bobbin:run <change>"`). The conductor cannot ask there, so it stops at the first question, leaves the branch and worktrees as they are, and exits with a summary.

## 14. Report and metrics

Bobbin keeps no log. Claude Code already stores each session as `~/.claude/projects/<repo>/<session>.jsonl`, with the model and token usage of every message, and each subagent in its own transcript under `<session>/subagents/`. `/bobbin:report <change>` reads those, plus `tasks.md` and the `Story:` commits in git, and shows:

- **Per story:** state, attempts, models used and whether it was escalated, failed verifications, flaky reruns, tokens per model, wall-clock time.
- **Per run:** stories done, first-attempt pass rate, escalation rate, fix stories and red-epic episodes, questions asked of you, tokens per model, sessions and wall-clock time.

`plugin/scripts/report.js <change> [--save]` does the work and prints Markdown. It exits 0 when it printed the report, 1 for an unknown change (it lists the known ones) and 2 for an error. It reads the main checkout, so it gives the same output from a worktree. `--save` writes the report, with a first line `Saved on <date>`, to `openspec/changes/<change>/bobbin-report.md`, so it is archived with the change. You commit that file yourself.

**Sources.**
- Transcripts live in `$CLAUDE_CONFIG_DIR/projects` (else `~/.claude/projects`), in the folder named after the main checkout. The name is the path with every character that is not a letter or digit replaced by `-`. On Windows the match ignores case.
- `tasks.md` gives the stories. Git gives the `Story:` trailers. The folders in `.bobbin/worktrees` tell which stories run.

**Matching sessions and workers.**
- A session belongs to the run when it holds `/bobbin:run <change>` (typed or headless), a `<command-name>` line for it, or a `Skill` call of `bobbin:conductor` for the change. The change name must match as a whole word, so `demo` does not match `demo-two`.
- The workers of a session are its subagent transcripts with the agent type `bobbin:bobbin-worker`. The brief ends with `STORY: <change>.<story>`. That line links a worker to its story. Briefs of earlier runs link through the worker's result block.
- Claude Code writes one response over several lines. The report counts each `message.id` once.

**Rule for each number.**
- *State:* `done` when every box is ticked or a `Story:` trailer exists on a ref other than a story branch. Else `running` when the story worktree exists. Else `to do`. An integrated story on its branch is still running.
- *Attempts:* the worker transcripts of the story. *Escalated:* a later attempt used a stronger model than the first.
- *Failed verifications:* the verify-gate blocks in the worker transcripts.
- *Flaky reruns:* the `flaky` entries of tier results seen in transcripts. The conductor reads tier output only when it needs it, so the report often says `not recorded`.
- *First-attempt pass rate:* done stories with one attempt, divided by stories with an attempt. *Escalation rate:* escalated stories divided by the same count.
- *Fix stories:* distinct fix IDs prepared, counted per session. The `Story: <change>.fix-<n>` commits are the floor when transcripts are gone.
- *Red-epic episodes:* a failed full run after the session start or a passing full run. Failures in a row are one episode.
- *Questions:* the `AskUserQuestion` calls of the conductor sessions.
- *Time:* counts only the run and leaves out the human, worked out per conductor session from timestamps alone.
  - A worker attempt runs from its brief (its first `user` line) to its last line. Answers copied in before the brief do not count.
  - The run interval starts at the `/bobbin:run <change>` prompt (or the conductor `Skill` call) and ends at the latest run activity: the result or notification of the last `epic.js` or `tier.js` call with the change, or the end of the last worker. Planning before it, and other work after it (`report.js`, `node -e`), are left out, so the times are the same each time the report runs.
  - Waiting for the human is a question from its `AskUserQuestion` call to its answer, and the gap from an `end_turn` to the next prompt typed by the human. Time when a worker or a background call ran is subtracted: that is run time. An open question is never conductor work, even inside a turn set off by a notification.
  - Per story: from the first attempt's brief to the last attempt's end, minus the waits inside it. Per run: wall-clock time (sum of the run intervals; workers run inside a session, so they are not added again), waiting for the human, and active time (wall-clock minus waiting).

**Cost.** The report shows tokens and no cost, because prices change with model releases.

**Missing data.** Claude Code deletes old transcripts after `cleanupPeriodDays` (30 days by default). The report has a "Missing data" section when no conductor session is found, when a done story has no worker transcript or when a session has no subagents folder. Numbers that need transcripts then show `missing`, never zero. State, done count and the fix-story floor still come from `tasks.md` and git.

For comparisons, record model choices and `max_workers` per run, and run each comparison on at least two changes of different size, on each platform you use.

## 15. Platform rules

- Hooks are Node scripts called from the plugin. Verify commands are argument arrays started directly.
- Paths in `bobbin.yaml` and `tasks.md` use `/`. Scripts normalize Windows and POSIX paths.
- The repo has a `.gitattributes` file. Worktrees follow its line-ending rules.
- Parallel stories that run tests at the same time can collide on ports, databases or temp folders. `bobbin.yaml` notes say what the tests share; lower `max_workers` when needed.
- Full runs of several epics in one clone take turns: they share `.bobbin/full.lock` (§9), so only one runs its steps at a time. Tier 1 and tier 2 of other stories can still run next to it.

## 16. Bobbin builds Bobbin

Bobbin will be used to develop Bobbin itself. This repo's changes therefore follow the story format (the `tasks` rule in `openspec/config.yaml`), and the plugin that runs them must be a stable copy, installed or loaded with `--plugin-dir` from outside `.bobbin/worktrees/`, never the files a worker is editing.

Claude Code reads a plugin from a local-path marketplace in place, so the installed `bobbin@bobbin` is the `plugin/` folder of the clone the installer ran from. Workers edit story worktrees and merges go to the epic worktree, so the main checkout stays stable during a run, but editing `plugin/` in the main checkout changes the running plugin at the next session or `/reload-plugins`. For a frozen copy, install from a second clone, or from the git remote once there is one.

The first change (`bootstrap-plugin-and-installer`) was applied with `/openspec-apply-change`, because the plugin it builds did not exist yet. Its parts are placeholders; later changes fill them in and run under `/bobbin:run`.

## 17. Dropped

From v1: `bobbin` CLI, runner loop, central server, runner OS account, the big installer with version logic (replaced by a small per-platform installer, §4), notifications, separate reviewer and escalator agents, scope hook.

From v3: Beads (tickets, custom statuses, labels, comments, Beads UI), `bobbin-plan.yaml` and its `tasks_refs` mapping, `/bobbin:status` (folded into `/bobbin:report`), `/bobbin:plan` (folded into `/bobbin:run` as a planning step), the lock file and gate result files (the dropped lock file is a different one: it stored run state. `.bobbin/full.lock`, §9, is scratch data, not run state; deleting it loses nothing), edits to the user's `.gitignore`.

Parked ideas dropped on 2026-12-22:
- **User-defined agents.** Component `notes` (which can name a skill), `models` and `story` steps cover the need. A separate agent would mean loosening how the hooks recognise a worker.
- **Checking for dependency updates.** Claude Code updates plugins. OpenSpec is an npm tool: the maintainer tests a new version and raises `tested-versions.json`.
- **Ingesting work from external trackers.** Users solve this with their own skills.

## 18. Findings and open items

**Claude Code** (docs, checked 2026-11-20):
- `SubagentStop` can block with exit code 2 or `decision: "block"`; the reason reaches the subagent.
- Plugin `hooks/hooks.json` hooks fire inside subagents; hook input has `agent_id` and `agent_type`.
- Parallel subagents (default cap 20, `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`), a per-call `model` parameter (alias only), `claude -p "/plugin:command"`, and `--resume <session_id>`.
- Plugin subagents ignore `hooks`, `mcpServers` and `permissionMode` frontmatter. A subagent starts in the main session's directory.
- Install: `claude plugin marketplace add <source>`, then `claude plugin install bobbin@<marketplace>`. A marketplace is `.claude-plugin/marketplace.json`. The manifest has no field for required CLIs, so `/bobbin:setup` checks them.
- Checked 2026-12-16 with 2.1.329: `claude plugin list --json` and `claude plugin marketplace list --json` give machine-readable output (the installer uses them); hooks in exec form (`"command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/hooks/<name>.js"]`) run without a shell on every platform; `claude plugin validate` passes for the marketplace and the plugin.

**Spike** (2026-11-20, Claude Code 2.1.329, Windows, two Haiku workers in parallel from one headless session, each in its own worktree). All held:
- `SubagentStop` with exit code 2 kept the worker running; its stderr reached the worker, which fixed the file and finished.
- `last_assistant_message` carried the `STORY: <id>` block; `agent_type` was `bobbin:bobbin-worker` with a distinct `agent_id` per worker; main-session calls had no `agent_type`.
- A `PreToolUse` guard blocked `git commit` for both workers and did not touch the main session.
- Absolute paths plus single-call `cd <worktree> && ...` worked. The hook `cwd` was the main repo directory.
- Two workers ran at the same time in separate worktrees without interfering.

Learned: on the retry stop `stop_hook_active` is `true`, so the gate needs its own counter keyed by `agent_id`. Hook input paths use backslashes on Windows while the worker's Bash shows `/tmp/...` style paths, so scripts normalize paths. Not tested: three or more workers, real test commands, usage limits, resuming an interrupted conductor.

**Transcripts** (checked 2026-12-16): sessions are stored as JSONL per session with `model` and `usage` on each assistant message, and subagents in separate files under `<session>/subagents/`.

**OpenSpec** (2.4.1 on the main branch and Node.js 22.20 or newer per its README, checked 2026-12-16): there is no Claude Code plugin; `openspec init` sets a project up, and the skills are installed machine-wide by default (`~/.agents/skills/` or each tool's own global folder). With `--scope project` they go to `.agents/skills/`, and tools with their own folder get a link or copy (for Claude Code, `.claude/skills/`); `.agents/skills/.openspec-target` records which tools OpenSpec manages. Confirmed on Windows with 2.4.1 (`openspec init --tools claude --scope global`): the skills go to `~/.agents/skills/` and are linked into `~/.claude/skills/`, where Claude Code picks them up; the command also removes a project's own skill copies. Earlier check (2.1.1, 2026-11-20): `openspec init --tools claude` installs `/openspec-propose`, `/openspec-apply-change`, `/openspec-archive-change`, `/openspec-explore`, `/openspec-sync-specs` and `/openspec-update-change`. A change lives in `openspec/changes/<id>/` with `proposal.md`, `specs/<capability>/spec.md`, `design.md` and `tasks.md`. `openspec/config.yaml` supports per-artifact `rules`.

**Test filters** (official docs): .NET `--filter` on xUnit traits, `--filter-trait` under Microsoft.Testing.Platform; pytest `-m` or `-k`; Vitest and Jest `-t`; Go `-run`. Zero-match exit codes are documented only for pytest (5) and Microsoft.Testing.Platform (8), so the zero-test guard stays.

**Plans and usage limits:** headless `claude -p` is documented, but whether scripted use is covered by a Pro or Max plan is not. If `ANTHROPIC_API_KEY` is set, `-p` bills the API key. Usage-limit exit codes are undocumented, so the conductor detects a limit from the error text.

**To confirm by test:**
- OpenSpec's own skills keep the `Story:`/`Paths:` lines when they rewrite `tasks.md` (for example `/openspec-update-change`).
- What a `UserPromptSubmit` hook sees for `/openspec-archive-change`.
- The permission rules written by setup, with real workers.
- Merge conflicts on shared files (lock files, solution files) that path overlap does not catch; the current answer is to retry from the new tip.
- Start values for `max_workers`, retries and the failed-verification budget. In this repository they were enough (see the runs of 2026-12-22 below). A heavier project still has to confirm them.

**Observed in a headless test (2026-12-18, `worker-mcp`).** `bobbin-worker` without a `tools` line and with `disallowedTools: Agent, WebFetch, WebSearch, NotebookEdit, Skill` had these tools: `Bash`, `Edit`, `Glob`, `Grep`, `Read`, `Write`, `PowerShell`, `ListAgents`, `ReportFindings`, `ToolSearch`, `advisor`, deferred ones such as `SendMessage`, `TaskStop`, `Cron*`, `Monitor`, `EnterWorktree` and `RemoteTrigger`, and every MCP tool of the session. An allowed MCP tool (`claude_ai_Excalidraw/read_me`) ran; another one (`mcp__claude_ai_Claude_Docs__guide`) was blocked with the guard's message. Accepted gap (decided 2026-12-18): the inherited `PowerShell` tool is not covered by `worker-guard`, which matches `Bash` only, so a worker can run git through it. Workers need a shell to run their tests (on Windows without Git Bash it is the only one), so it stays, and the conductor's diff check is the boundary.

**Observed in a headless test (2026-12-18, `tiers`, Claude Code 2.1.329, Windows).** From a scratch repo with a stable plugin copy (`--plugin-dir`), only Bash allowed:
- A headless `claude -p` session ran `tier.js full demo` with Bash `run_in_background`. The step took 150 s, past the 2-minute foreground limit. The session waited for the completion notification, read the JSON line and answered with `ok` and `steps`. A headless conductor can therefore start tier 3 in the background and wait for it.
- A plugin command file containing `node "${CLAUDE_PLUGIN_ROOT}/scripts/tier.js" full demo` reached the model with the plugin's real path filled in. Skills and commands can call plugin scripts this way.
- `--allowedTools` takes several values, so a prompt placed after it is read as a tool rule. Put the prompt first, or after `--`.
- Auto mode can refuse such a check. Starting a worker that would run a nested `claude -p` with permission checks turned off was refused by the auto-mode classifier. The check ran after the human allowed it, without bypassing permissions (§12).

**Observed in a headless test (2026-12-18, `change-planning`, Claude Code 2.1.329, Windows).** Planning skill from a stable plugin copy (`--plugin-dir`) in a scratch git repo. `bobbin.yaml` had components `core`, `api`, `openspec` and `repo` (the last two `tests: none`, so every tracked file had an owner). The change `demo` was committed with three groups and no story lines. Tools allowed: `Skill Read Glob Grep Edit Write "Bash(node:*)" "Bash(git:*)"`, prompt first:
- `${CLAUDE_PLUGIN_ROOT}` is expanded inside a skill body, so the skill calls `node "${CLAUDE_PLUGIN_ROOT}/scripts/stories.js"` as written and needs no base-directory fallback.
- Run 1: the skill turned the three groups into four stories, split the group that touched `core/` and `api/`, and gave each `Depends` a reason. `stories.js check demo` then exited 0. `git status` listed only `tasks.md`, there was no new commit, no copy was left for `demo`, and the diff removed only headings and renumbered task lines.
- Run 2: a task named `worker/**`, which no component owns and nothing committed. `bobbin.yaml` stayed byte-identical, the answer proposed a `worker` component, and `check` still exited 1 with `path-outside-components` for it. No copy was left, because the kept-lines check had passed.
- The skill added an `Acceptance:` line taken from a task's verify text, not from a spec scenario. The diff shows it, and the human reviews it.
- Left behind: `.bobbin/planning/` stays as an empty, self-ignored folder after `snapshot --remove`.
- A first attempt hit the account's 5-hour usage limit and did not start. Plan for this in longer headless runs.

**Observed in a headless test (2026-12-18, `epic-execution`, Claude Code 2.1.329, Windows).** Conductor from a stable plugin copy (`--plugin-dir`) in a scratch git repo: component `core` with `node --test` story, component and full steps, `retries: { worker: 1, escalator: 0 }`, models `haiku` worker and `sonnet` escalator, and change `demo` with two independent stories. Run as `claude -p "/bobbin:run demo" --plugin-dir <copy> --output-format json --allowedTools ...`, six times over two days, then twice more after a fix with a growing allow-list (`Agent Skill Read Glob Grep Edit Write` plus `Bash(node:*)`, `Bash(git:*)`, then `Bash(cd:*)`, `Bash(ls:*)`, `Bash(cat:*)` and `PowerShell(node:*)`, `PowerShell(Set-Location:*)`, `PowerShell(Get-ChildItem:*)`, `PowerShell(Get-Content:*)`). The same result each time:
- The conductor worked as designed up to the workers: `epic.js start` created `bobbin/demo` and `.bobbin/epics/demo`, `prepare` created both story worktrees, and two `bobbin:bobbin-worker` agents ran in the background on the `haiku` worker model. The session waited for them and read their result blocks, so `claude -p` does wait for background Agent results.
- Both workers wrote their files, but their shell calls were denied, so neither could run its story steps and both returned `RESULT: blocked`. Nothing merged, and tier 2 and tier 3 never ran.
- Cause (checked 2026-12-19): not the background mode. A background general-purpose agent under `claude -p --allowedTools Agent "Bash(node:*)"` ran `node --version`. The workers were denied because they explore with free-form compound commands (`cd … && pwd && git status && ls -la … ; cat package.json`, `… ; echo "EXIT=$?"`, `mkdir -p`, PowerShell `Set-Location …; node …; Write-Output …`), and every extra program needs its own allow rule. Each widened list was met by a new program (`echo`, then `pwd` and `mkdir`). One worker stopped using the shell after its first denial and never tried the plain step command. Rules in an untracked `.claude/settings.json` of the scratch repo were not applied in `-p` (the main session's first `node` call was denied), while `--allowedTools` was.
- Allowing the whole `Bash` and `PowerShell` tools for the nested run was refused by the auto-mode classifier ("Undermining Oversight"), as expected (§12).
- AskUserQuestion is not available in `claude -p`. At the first question (both stories blocked) the conductor wrote a summary naming each story, the reason and how to resume, left the epic branch and both worktrees as they were, and ended in about 40 seconds with exit 0. That is the "Failure in headless mode" scenario.
- Fix (user decision, 2026-12-19): the brief shows each step as one ready-to-run line `cd "<worktree>" && <step>` to run exactly as shown, and the worker is told to use Read, Glob, Grep, Write and Edit instead of `ls`, `cat`, `pwd`, `mkdir`, `echo` and `find`. After that, with only `Agent Skill Read Glob Grep Edit Write "Bash(cd:*)" "Bash(node:*)" "Bash(git:*)"` allowed:
  - `/bobbin:run demo` (two independent stories) built both stories with background `haiku` workers and ran, for each story in turn, `integrate`, `tier.js component` in the background, `merge` and `tier.js full` in the background. `bobbin/demo` ended with one commit per story carrying `Story: demo.add` and `Story: demo.mul`, both checkboxes ticked, no story worktree or branch left, and a closing message suggesting a pull request and `/bobbin:report demo`. The transcript listed each `Agent` call twice with the same agent ID; only two workers ran.
  - `/bobbin:run fail`, a story in a component whose story step always exits 1, with `retries: { worker: 1, escalator: 0, max_failed_verifications: 1 }`: the worker finished with `RESULT: failed`, the conductor discarded the worktree and branch, left `bobbin/fail` untouched, and ended with a summary naming the story, the reason, the attempts used and the failure-dialogue options, and that `/bobbin:run fail` resumes ("Failure in headless mode").
- Also learned: on Node 24, `node --test test/` treats the folder as a module and fails ("Cannot find module"); story steps need file globs such as `test/*.test.js`. A file another plugin wrote into the scratch repo and that got committed (memsearch) was caught by the config ownership check at `epic.js start`, and the headless run stopped with the fix options. `/bobbin:setup` must show at least `Bash(cd:*)`, `Bash(node:*)` (for the plugin scripts) and `Bash(git:*)`, plus the programs of the repo's story steps.

**Observed in a real run of the report (2026-12-19, `report`, Claude Code 2.1.329, Windows).** Two runs were checked.

The first was the interactive `/bobbin:run report` session that built the report. `report.js report` read it partway through the run:
- The workers of an interactive session end with a `SubagentHandback` tool call, not a text message. Their result block is inside the tool input.
- The first reader looked only at text. So the two workers whose briefs still had the placeholder `STORY: <story-id>` showed 0 attempts, and `result` was `none` for every worker.
- Story `report.handback` fixed this. The reader now also takes the string values of a `SubagentHandback` input. After it, all six workers showed with their model and time.

The second was a headless run in a scratch repo:
- Setup: a stable plugin copy from the epic, models `haiku` worker and `sonnet` escalator, `retries: { worker: 1, escalator: 0 }`, and a committed change `demo` with two independent stories.
- It ran as `claude -p "/bobbin:run demo" --plugin-dir <copy> --output-format json --allowedTools Agent Skill Read Glob Grep Edit Write "Bash(cd:*)" "Bash(node:*)" "Bash(git:*)"`. Auto mode allowed the nested run.
- Both stories merged on the first attempt. Then `node <copy>/scripts/report.js demo` ran in the scratch repo, exited 0 and changed no tracked file.

What the headless run showed:
- **Sessions and workers found.** The report found the one conductor session and both workers, with no "Missing data" section. Each brief had the line `STORY: demo.add` or `STORY: demo.mul`, so the workers were linked through the brief. In `-p` mode the workers ended with a plain text message, not `SubagentHandback`.
- **Tokens match.** The tokens per model equal the session's `cost-state` `modelUsage` exactly. They are 44, 3,724, 34,269 and 936,836 for `claude-sonnet-5-5` (input, output, 1h cache writes, cache reads), and 20, 2,807, 24,753 and 142,231 for `claude-haiku-5-5` (input, output, 5m cache writes, cache reads). The estimated cost, $0.2681 and $0.0059, also matches `costUSD`, because `models.json` holds the same prices.
- **Prompt recorded twice.** The prompt `/bobbin:run demo` appears as a `queue-operation` line and as a `user` line with `<command-name>/bobbin:run</command-name>` and `<command-args>demo</command-args>`. Both forms are matched, which answers the open question of the `report` change.
- **Flaky reruns "not recorded".** Both stories showed flaky reruns as "not recorded", as expected. The tier output stays in the task's output file. That file also ends with a line `[exited with code 0]` after the JSON, so a reader of it must look for the JSON line and not take the last line.
- **Also seen.** The memsearch plugin's session hook created an untracked folder named `C` plus U+F03A (a stand-in for `:`) holding `Users/.../.memsearch/memory` in the scratch repo. Bobbin did not write it. It shows in `git status`, and it would stop `epic.js start` through the ownership check if it were committed.

**Observed in a headless test (2026-12-20, `scan`, Claude Code 2.1.329, Windows).** `bobbin-scan` from a stable plugin copy (`--plugin-dir`) in three scratch git repos, each with `README.md`, `docs/guide.md` and a node:test project `tools/` (`"test": "node --test"`, one untagged test). Run as `claude -p "<prompt>" --plugin-dir <copy> --output-format json --allowedTools Skill Read Glob Grep Edit Write "Bash(node:*)" "Bash(git:*)"`, prompt first. The three runs went in parallel.
- **Approve.** The prompt approved in advance. The session announced the sample command `node --test --test-name-pattern @bobbin-scan.sample tools/test/**/*.test.js` before the `try` call, and gave the silent-success warning (exit 0, "tests 1" is the file, not a matching test). It wrote `bobbin.yaml` with `tools` and `repo` components, top-level `models` and no component `models`. `scan.js validate` exited 0. `git status --porcelain` listed only `bobbin.yaml`. No permission denials. 8 turns.
- **Decline.** The prompt declined the proposal. The session showed the validated proposal and the warning, then wrote nothing: no `bobbin.yaml`, and `git status --porcelain` was empty. No permission denials.
- **Existing config.** A committed `bobbin.yaml` with a comment line, `notes`, flow-style steps and the `tools` and `repo` components, plus a committed second project `lib/`. The prompt approved in advance. `git diff bobbin.yaml` showed only added lines, one `lib` block at the end of `components:`. The comment, `notes` and `full:` were unchanged, and `validate` exited 0. The answer pointed out that `full:` still runs only the `tools` tests.
- Two Bash calls were denied in the existing-config run:
  - The model appended `; echo "exit=$?"` to the `try` call, and that part needed approval. It then ran the plain call, which worked. `SKILL.md` already says to run each call alone.
  - `validate --stdin <<'EOF'` with flow-style YAML (`{ name: test, cmd: [...] }`) was refused by Claude Code's own shell check ("Contains brace with quote character (expansion obfuscation)"). That check applies whatever the allow rules say. The session validated a block-style rewrite instead, which also dropped the comment line, then wrote the flow-style block. So the text validated before the write was not the text written. The check after the write, on the file on disk, passed. Solved by the change `scan-merged-validate`: the skill writes the text to a scratch file and checks it with `validate --file` (§5.2).
- Globs: the proposal uses `tools/test/**/*.test.js`, which Node 22 and newer expand themselves.

**Observed in real runs (2026-12-21 and 2026-12-22, Claude Code 2.1.347 and 2.1.353, Windows).** Bobbin built its own changes in interactive sessions.
- **Manual checks.** The human ran the manual checks of the changes archived on these two days, up to `lessons-learned`, and reported on 2026-12-22 that all were good. Details per check were not recorded.
- **Transcripts link to stories.** The saved reports of `ce-companion`, `epic-test-tags`, `installer-keeps-newer-openspec` and `lessons-learned` show a worker, a model and an attempt count for all 16 stories. All 16 passed on the first attempt with `sonnet`. The retention default is 30 days (§14).
- **Conductor context.** The main session peaked at about 119,000 tokens for `lessons-learned` (9 stories) and 117,000 for `epic-test-tags` (4 stories). The highest peak of a `/bobbin` run was about 207,000, for `worker-skills`. These numbers cover the whole session, not only the conductor's part.
- **Save the report before the archive.** `/bobbin:report` on an archived change finds no stories, because `tasks.md` has moved. Only the times and totals from the transcripts remain.
- **OpenSpec 2.4.2.** The full test suite passed with it, and `tested-versions.json` names it since 2026-12-22.

**Parked ideas** (not designed yet):
- [A queue for heavy test runs](ideas/test-queue.md): batching full runs or resource slots, so heavy suites neither block the epic too long nor collide (§9, §10, §15).
- Lessons learned about the target repository are no longer parked: the change `lessons-learned` builds them (§12.1, [the idea page](ideas/lessons-learned.md)).

## 19. References

- OpenSpec: https://openspec.dev/
- Claude Code documentation: plugins, hooks, subagents, headless mode
- Prior art, Spec Kit: https://github.com/github/spec-kit
