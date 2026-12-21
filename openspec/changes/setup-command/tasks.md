# Tasks

## 1. Setup script
Story: script
Paths: plugin/lib/setup.js, plugin/scripts/setup.js, plugin/lib/skills.js, plugin/lib/go.js, test/lib/setup.test.js, test/packaging/setup-script.test.js
Acceptance: `node plugin/scripts/setup.js check [--servers <a,b>]` prints one JSON line with the result of design decision 3 and changes no file; `setup.js prepare` writes only `.bobbin/.gitignore`; bad arguments exit 2

- [x] 1.1 Create `plugin/lib/setup.js` with `checkSetup(repo, opts)` and `prepare(repo)` (design decisions 2 to 6). Take `{ home, run, platform, nodeVersion }` as options. Reuse `skillsInstalled` from `plugin/lib/skills.js`, `ensureBobbinDir` from `plugin/lib/bobbin-dir.js`, `checkConfig` from `plugin/lib/validate-config.js`, `permissionRules` from `plugin/lib/mcp.js` and the helpers of `plugin/lib/git.js`; do not copy their logic. Read the tested versions from `plugin/tested-versions.json`. Export the story rule text as `STORY_RULES`. First move `skillsInstalled` and its skill names out of `plugin/lib/go.js` into a new `plugin/lib/skills.js` that exports them, and make `go.js` require it; change nothing else in `go.js`, and the existing tests in `test/lib/go.test.js` must still pass unchanged.

  Verify with tests in `test/lib/setup.test.js`, named `@setup-command.script ...`, in temp git repos built like `test/lib/go.test.js`, with a temp home and a fake `run`:
  - machine states: all ready; `openspec` missing (with the installer `fix` for `win32` and for `linux`); Node.js below the tested version is `too-old`; `openspec` older is `other-version` and newer is `newer`, both with the `npm install -g @fission-ai/openspec@<tested>` fix; `machineReady` is false only for `missing` and `too-old`;
  - `openspec.initialized` false without `openspec/`, and `skills` false without `openspec-propose/SKILL.md` in the temp home;
  - `storyRule.present` false for a config without the rule and true after the snippet is appended under `rules.tasks`;
  - `STORY_RULES` equals the first three `tasks` rules of this repository's `openspec/config.yaml` (read the file in the test);
  - `bobbinDir` before and after `prepare`; a second `prepare` returns `created: false` and changes no file; the repo's `.gitignore` is unchanged;
  - permissions: a `bobbin.yaml` with story step `["node", ...]`, component step `["npm", "test"]` and `mcp: [context7, github/get_file_contents]` gives the rules of design decision 5 in order, each once, including `Bash(npm:*)`, `mcp__context7` and `mcp__github__get_file_contents`; a rule in `.claude/settings.local.json` is `present`; a missing `bobbin.yaml` gives only the fixed rules;
  - mcp: `--servers` value `context7,jetbrains` with `mcp: [context7, playwright]` gives `missing: [playwright]` and `unlisted: [jetbrains]`; an empty list gives `none: true`; no servers option gives `mcp: null`.
- [x] 1.2 Create `plugin/scripts/setup.js` with the calls `check [--servers <list>]` and `prepare` (design decision 2). It prints one JSON line. Exit 0 for a result, 2 with `{ ok: false, error }` for an unknown call, an unknown option, a server name that does not match `^[A-Za-z0-9_-]+$`, or no git repository.

  Verify with tests in `test/packaging/setup-script.test.js`, named `@setup-command.script ...`, that start the script with `process.execPath` in a temp repo: `check` prints one JSON line and `git status --porcelain` is the same before and after; `prepare` makes `git check-ignore .bobbin/worktrees` succeed; `--servers ../x`, `--foo` and `wipe` exit 2.

## 2. Setup command
Story: command
Depends: script
Paths: plugin/commands/setup.md, test/packaging/setup.test.js, test/packaging/inventory.test.js
Acceptance: `/bobbin:setup` follows the procedure of design decision 8, uses only the setup script for checks, and never writes Claude Code settings, `.gitignore` or git

- [ ] 2.1 Replace `plugin/commands/setup.md` with the procedure of design decision 8. Keep the frontmatter `description`. In the body:
  - call `node "${CLAUDE_PLUGIN_ROOT}/scripts/setup.js" check --servers <list>`, and say how to build the list from the session's `mcp__<server>__<tool>` tools;
  - name the init command `openspec init --tools claude --no-animation --no-copilot-cloud`, and the installer `install/install.ps1` and `install/install.sh`;
  - add the story rule as a text edit with the three cases of design decision 4;
  - call `bobbin:bobbin-scan` with the `Skill` tool, and tell it that setup started it;
  - show the permission rules and say they go in `.claude/settings.json` or the user's own settings;
  - end with the summary, the next steps and the update line (`/plugin`, `claude plugin update bobbin`);
  - forbid writes to Claude Code settings and `.gitignore`, and git writes ("no `commit`, `merge`, `push` or `worktree`");
  - add the headless rule of `go.md`.

  Verify with tests in `test/packaging/setup.test.js`, named `@setup-command.command ...`, that read the file: a real `description`; the body names `scripts/setup.js`, `check`, `prepare`, `--servers`, `openspec init --tools claude`, `install.ps1`, `install.sh`, `bobbin:bobbin-scan`, `.claude/settings.json`, `/bobbin:go`, `/bobbin:run`, `/bobbin:report`, `claude plugin update bobbin` and `AskUserQuestion`; the body does not contain `placeholder`; the body contains no `git commit`, `git merge`, `git push` or `git worktree` command line.
- [ ] 2.2 In `test/packaging/inventory.test.js`, add `scripts/setup.js` to the required parts.

  Verify: add `@setup-command.command` to the name of the test `every inventory part is present`, and `node --test --test-name-pattern "@setup-command.command" test/packaging/*.test.js` passes.

## 3. Scan hint
Story: scan-hint
Depends: script
Paths: plugin/skills/bobbin-scan/SKILL.md, test/packaging/scan-skill.test.js
Acceptance: `bobbin-scan` run on its own ends with the unlisted MCP servers hint from `setup.js check`, and skips it when `/bobbin:setup` started it

- [x] 3.1 In `plugin/skills/bobbin-scan/SKILL.md`, add a last procedure step (design decision 7): unless `/bobbin:setup` started the scan, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/setup.js" check --servers <list>` with the session's server names, and list `mcp.unlisted` with the entry to add to `mcp`. With `mcp.none`, give the editor hint of the `project-setup` spec. Change no file for the hint.

  Verify with tests in `test/packaging/scan-skill.test.js`, named `@setup-command.scan-hint ...`: the skill names `scripts/setup.js`, `--servers`, `unlisted` and `/bobbin:setup`. Change the existing test `every script call is node scan.js with a known subcommand` so that it also accepts `node "${CLAUDE_PLUGIN_ROOT}/scripts/setup.js" check`, and add `@setup-command.scan-hint` to its name. Then `node --test --test-name-pattern "@setup-command.scan-hint" test/packaging/*.test.js` passes.

## 4. Design document
Story: docs
Paths: docs/design.md
Acceptance: `docs/design.md` describes the setup script in §4 and §7, and the permission rules match design decision 5

- [x] 4.1 In `docs/design.md` §4, item 2: name the setup script, the rules `Bash(cd:*)`, `Bash(node:*)` and `Bash(git:*)` (with the reason of design decision 5), and that MCP servers come from the session's tools. In §7, change the `/bobbin:setup` row to "Command; script `plugin/scripts/setup.js`".

  Verify: `grep -n "scripts/setup.js" docs/design.md` finds §4 and §7, and `grep -n "Bash(git:\*)" docs/design.md` finds §4.
