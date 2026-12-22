# Bobbin quick start

Bobbin is a Claude Code plugin that runs an [OpenSpec](https://openspec.dev/) change for you. It splits the work into stories, runs a worker for each story in its own git worktree, checks each one with your tests, and merges only green work. When something goes wrong it retries, escalates to a stronger model, and then asks you.

This page explains the main ideas and walks through one change. For the full design, see [design.md](design.md).

## Main ideas

1. **The OpenSpec change is the plan.** Each `##` group in the change's `tasks.md` is one *story*. A few lines under the heading say what the story may touch.
2. **Progress is the checkboxes. History is git.** Bobbin ticks a story's checkboxes in the same commit that merges it. There is no ticket store and no state file.
3. **One worker, one worktree, one story.** Workers only edit files. They never commit or merge.
4. **Three test tiers.**
   - Tier 1: the story's own tagged tests, while the worker works.
   - Tier 2: the affected components, before merge.
   - Tier 3: the full suite (integration, UI, end-to-end), on the epic branch after every merge. Nothing else merges and no new worker starts while it runs.
5. **Merges happen one at a time, and only when green.** That keeps the epic branch green. If it still turns red, merges stop until a fix story repairs it.
6. **Strict rules, enforced by hooks.**
   - A worker can't finish until its tests pass.
   - A worker can't run git write commands.
   - A change can't be archived before its work is merged.
7. **Retries and fallback, then you decide.** Worker attempts come first, then a stronger model. After that, the conductor (your own session) asks you what to do.
8. **Numbers without an extra log.** `/bobbin:report` reads what Claude Code already records: attempts, models, tokens and time.

## Requirements

Supported on Windows, macOS and Linux.

| You need | Version | How to get it |
|---|---|---|
| Claude Code | current | Install it first; the installer only checks it |
| Git | any recent | Git for Windows on Windows. The installer can install it |
| Node.js (with npm) | 22.20 or newer (LTS) | Needed by OpenSpec and by Bobbin's hooks. The installer can install it |
| **OpenSpec CLI** | the tested version | **Required.** Bobbin wraps OpenSpec and does not work without it. The installer runs `npm install -g @fission-ai/openspec@<tested>`. A newer OpenSpec is kept; the installer only warns. |
| **OpenSpec skills for Claude Code** | same | **Required.** `/openspec-propose`, `/openspec-archive-change`, ... OpenSpec installs them machine-wide, so your repo stays clean |
| Bobbin plugin | latest | The installer adds the Bobbin marketplace and installs the plugin into Claude Code |

## 1. Install and set up

**Once per machine**, run the installer from the Bobbin repository:

```powershell
# Windows (PowerShell)
.\install\install.ps1
```

```bash
# macOS and Linux
sh install/install.sh
```

If PowerShell refuses to run the script, use `powershell -ExecutionPolicy Bypass -File install\install.ps1`.

It checks everything in the table above and installs what is missing after asking you, using winget, brew, or apt-get/dnf, plus npm and `claude plugin install`. The plugin comes from the Bobbin clone you run the installer from: it is added as the marketplace `bobbin` and the plugin is installed as `bobbin@bobbin`. It ends with a clearly marked list of anything still missing and how to fix it. Options:
- `--check` only reports and changes nothing;
- `--yes` installs without asking.

You can run it again at any time.

**Once per repository**, in Claude Code:

```text
/bobbin:setup
```

Setup checks the machine first and sends you back to the installer if something is missing. Then it:
- initializes OpenSpec in the repo;
- adds a rule so OpenSpec writes `tasks.md` in story format;
- proposes a `bobbin.yaml` for you to review;
- writes permission rules so workers don't prompt you on every command.

It doesn't touch your `.gitignore`, and you can run it again at any time.

## 2. Check `bobbin.yaml`

This file tells Bobbin what your components are and how to test them. Setup proposes it; you own it. A small example for a .NET API with a web front end:

```yaml
test_tagging: |
  Tag every test you add or change with the change name.
  .NET: [Trait("epic", "<change>")]. Vitest: start the test name with "@<change> ".

components:
  api:
    paths: ["src/Api/**", "test/Api/**"]
    tests: ["test/Api/**"]
    models: { worker: opus }   # complex component: start on the stronger model
    story:      # tier 1: only this story's tests
      - { name: test, cmd: ["dotnet", "test", "test/Api", "--filter", "epic={change}"] }
    component:  # tier 2: the whole component
      - { name: test, cmd: ["dotnet", "test", "test/Api"] }
  web:
    paths: ["web/**"]
    tests: ["web/**/*.test.ts"]
    story:
      - { name: test, cmd: ["npm", "test", "--prefix", "web", "--", "-t", "@{change}( |$)"], windows: ["npm.cmd", "test", "--prefix", "web", "--", "-t", "@{change}( |$)"] }
    component:
      - { name: test, cmd: ["npm", "test", "--prefix", "web"], windows: ["npm.cmd", "test", "--prefix", "web"] }
  repo:
    paths: ["*", "docs/**"]
    tests: none                # docs and config: no tests of their own
    models: { worker: haiku }  # simple component: docs and config

full:           # tier 3: everything, on the epic branch after every merge
  - { name: all, cmd: ["dotnet", "test"], timeout_minutes: 30 }

retries:  { worker: 2, escalator: 1, max_failed_verifications: 3 }
models:   { worker: sonnet, escalator: opus, fixer: opus }
parallel: { max_workers: 3 }
```

Commands are argument arrays, not shell strings. `{change}` is replaced with the change name and `{change_safe}` with the same name with non-alphanumerics turned into `_` (for pytest). Tests carry the change tag, so a story step runs every test of the change so far. `{id}` (the story ID) is optional and not meant for the tag filter. Every component needs `tests`: the globs of its test files, or `tests: none` for parts without tests, such as docs.

**Moving from story tags.** Older Bobbin versions tagged tests with the story ID (`add-upload.parser`). The guard now looks for the change name (`add-upload`) on the lines a story adds, so old-form tags do not count. Change your story filters to `{change}` and your `test_tagging` note to the new form. Bobbin does not edit old tests; retag them yourself if you want them selected by the change filter.

**MCP for workers.** By default workers can call no MCP tools. To let them use some, add a top-level `mcp` list. A server name allows all its tools; `<server>/<tool>` allows one. The list applies to every worker.

```yaml
mcp:
  - plugin_playwright_playwright   # every tool of this server
  - github/get_file_contents       # one tool only
```

**Models.** The top-level `models` apply to the whole repo: stories start on `worker`, move to `escalator` after failed attempts, and `fixer` repairs a red epic branch. A component can override any of them, so a complex part of a monorepo starts on a stronger model and a simple part on a cheaper one. A story that spans several components uses the strongest model among them. Setup does not guess these overrides; add them where you know a component is hard or easy, and use `/bobbin:report` to see whether they pay off.

## The short way: `/bobbin:go`

Sections 3 to 6 below walk through each step by hand. Or start with one command and call it again for each next step:

```text
/bobbin:go add CSV export for orders     a description, or a file such as docs/prd/export.md
/bobbin:go add-csv-export                continue the change
/bobbin:go                               continue the only open change
```

Each call reads where the change stands from OpenSpec, `tasks.md` and git, does the next step, and stops when it needs you:

1. It proposes the change and checks the stories.
2. It shows the diff and stops. You review and commit. Then call it again, best in a fresh session.
3. It runs the stories with `/bobbin:run`.
4. When all stories are done, it stops. You review and merge the epic branch.
5. It offers to save the report, archives the change, and asks you to commit.

It keeps no state of its own, so you can stop anywhere and call it again later.

## 3. Write a change

Use OpenSpec as usual:

```text
/openspec-propose add CSV export for orders
```

## 4. Prepare the stories

Each group in `tasks.md` becomes a story. It looks like this:

```markdown
## 1. Export endpoint
Story: endpoint
Paths: src/Api/Export/**, test/Api/Export/**

- [ ] 1.1 Add GET /orders/export returning CSV; verify with an API test for two orders
- [ ] 1.2 Return 400 for an invalid date range; verify with a test

## 2. Export button
Story: button
Paths: web/src/orders/**
Depends: endpoint
Acceptance: the button downloads the file named orders-<date>.csv

- [ ] 2.1 Add the button to the orders page; verify with a component test
```

- `Story`: a short key. The story ID is `<change>.<key>`, e.g. `add-csv-export.endpoint`. Tests are tagged with it.
- `Paths`: the only files the story may change.
- `Depends` (optional): stories that must be merged first.
- `Acceptance` (optional): what must be true when the story is done.

A small change with a single group needs only the `Paths` line. It is one story, and its ID is the change name:

```markdown
## 1. Fix login redirect
Paths: src/Api/Auth/**, test/Api/Auth/**

- [ ] 1.1 Redirect to the original page after login; verify with an API test
```

With the rule from setup, `/openspec-propose` usually writes these lines for you. Commit the change folder before you run it; `/bobbin:run` refuses to start while it has uncommitted edits.

If the lines are missing or a group is too large, `/bobbin:run` lists the problems and offers to fix them. Its planning step edits only `tasks.md`. You review the edit and commit it, and then the run starts:

```bash
git diff openspec/changes/add-csv-export/tasks.md
git add openspec/changes/add-csv-export && git commit -m "Stories for add-csv-export"
```

## 5. Run it

```text
/bobbin:run add-csv-export              # parallel where possible
/bobbin:run add-csv-export sequential   # one worker at a time
/bobbin:run add-csv-export 2            # at most two workers
```

What happens:

```text
main checkout (untouched)
  |
  +-- bobbin/add-csv-export                  epic branch, in .bobbin/epics/add-csv-export
        ^            ^
        | merge 1    | merge 2               one at a time, only after tier 2 passes
        |            |
  story worktree   story worktree            .bobbin/worktrees/add-csv-export.endpoint, ...
  worker (sonnet)  worker (sonnet)           retry -> escalate to opus -> ask you
```

Each merge is one commit with the code and the ticked checkboxes, plus a `Story: add-csv-export.endpoint` trailer.

If a story fails after all attempts, the conductor asks you something like:

```text
Story add-csv-export.button failed at tier 2 (web/test) after 3 attempts
(2 x sonnet, 1 x opus). Last error: "orders-<date>.csv" expected, got "export.csv".
Options:
  1. Retry with a note from you
  2. Edit or split the story (I show the tasks.md diff first)
  3. Fix the spec and re-plan
  4. Skip it (stories that depend on it stay blocked)
  5. Stop the run
```

Interrupted? Run the same command again. It continues from the ticked checkboxes on the epic branch. This also covers a machine that went to sleep or restarted; if the session is still open after wake-up, it simply carries on (design §13).

## 6. Review, report, archive

When every story is merged and the full suite is green, the conductor tells you. Then:

1. Review the branch and open a PR from `bobbin/add-csv-export` into your main branch.
2. See the numbers:

   ```text
   /bobbin:report add-csv-export
   ```

   ```text
   add-csv-export: 2/2 stories done, 1 session, 41 min

   story     state  attempts  models        failed checks  tokens (in/out)
   endpoint  done   1         sonnet        1              812k / 38k
   button    done   3         sonnet, opus  4              1.9M / 95k

   first-attempt pass rate 50%   escalations 1   fix stories 0   questions to you 1
   ```

   Add `--save` to store it as `openspec/changes/add-csv-export/bobbin-report.md`, so it is archived with the change.
3. After the PR is merged, archive as usual:

   ```text
   /openspec-archive-change add-csv-export
   ```

   Bobbin blocks this while stories are unticked, still running, or the epic branch isn't merged.

## The `.bobbin/` folder

Bobbin keeps its scratch data in `.bobbin/`: worktrees and the verify gate's retry counters. **This folder must stay out of git.** Bobbin doesn't edit your `.gitignore`. Instead it creates `.bobbin/.gitignore` containing `*`, so the folder ignores itself. Nothing in it is needed to know where a run stands, so you can delete it between runs.

## Good to know

- Hooks are guards against mistakes, not a security boundary. Workers keep a shell and file tools so they can do their work, which leaves gaps (for example git through `PowerShell` is not checked); the README lists them. Use Bobbin on your own machine, under your own account.
- Parallel stories that share a test database or ports can collide. Say so in `bobbin.yaml` notes, or lower `max_workers`.
- Headless runs (`claude -p "/bobbin:run <change>"`) stop at the first point where the conductor would ask you.
