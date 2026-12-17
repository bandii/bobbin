# Tasks

## 1. Version and model lists
Story: lists
Paths: plugin/models.json, plugin/tested-versions.json, plugin/lib/models.js, test/lib/models.test.js
Acceptance: the conductor's "stronger of two aliases" question is answered from models.json order

- [x] 1.1 Add `plugin/tested-versions.json` with `openspec` `2.4.1` and `node` `22.20.0`; verify with a test in `test/lib/models.test.js` that parses it and finds one version string per key
- [x] 1.2 Check which model aliases Claude Code accepts for a subagent `model`, take their prices per token type (input, output, cache write, cache read) from Anthropic's pricing page today, and write `plugin/models.json` weakest to strongest with `prices_date`; verify the file parses and every alias has all four prices
- [x] 1.3 Add `plugin/lib/models.js` (`loadModels`, `rank`, `stronger`, `isKnown`); verify with `node --test test/lib/models.test.js` that `stronger("haiku", "sonnet")` is `sonnet` and an unknown alias is reported as unknown

## 2. Hook input, paths and the .bobbin folder
Story: hook-lib
Paths: plugin/lib/paths.js, plugin/lib/input.js, plugin/lib/bobbin-dir.js, test/lib/paths.test.js, test/lib/input.test.js, test/lib/bobbin-dir.test.js
Acceptance: `C:\Users\dev\repo` and `C:/Users/dev/repo` compare equal, and unknown input fields are ignored

- [x] 2.1 Implement `plugin/lib/paths.js` (`normalizePath`, `samePath`) per design.md; verify with `test/lib/paths.test.js` covering backslash, `/c/...`, `/tmp/...` and lower-case drive forms on Windows rules, and unchanged case-sensitive paths on POSIX rules (platform injected, so both run on any OS)
- [x] 2.2 Implement `plugin/lib/input.js` (`readHookInput`, `isWorker`), normalizing `cwd` and `transcript_path`; verify with `test/lib/input.test.js` that empty stdin gives `{}`, an unknown field parses, and `agent_type: "bobbin:bobbin-worker"` is a worker while a missing `agent_type` is not
- [x] 2.3 Implement `plugin/lib/bobbin-dir.js` (`ensureBobbinDir`); verify with `test/lib/bobbin-dir.test.js` in a temp git repo that `.bobbin/.gitignore` contains `*`, `git status --porcelain` shows nothing under `.bobbin/`, and a second call changes nothing

## 3. Bundled readers for bobbin.yaml and tasks.md
Story: readers
Paths: plugin/lib/vendor/**, plugin/lib/config.js, plugin/lib/stories.js, test/lib/config.test.js, test/lib/stories.test.js, test/fixtures/**
Acceptance: a missing bobbin.yaml is "no configuration", not a crash

- [x] 3.1 Vendor the single-file js-yaml 4.x build into `plugin/lib/vendor/js-yaml.js` with its LICENSE and a header naming the version; verify `node -e "require('./plugin/lib/vendor/js-yaml.js').load('a: [1, 2]')"` prints no error with no `node_modules` present
- [x] 3.2 Implement `plugin/lib/config.js` (`loadConfig`); verify with `test/lib/config.test.js` that the example `bobbin.yaml` from docs/design.md ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â§5.1 (as a fixture) loads, a missing file returns `status: "missing"`, and broken YAML returns `status: "invalid"` with a line number
- [x] 3.3 Implement `plugin/lib/stories.js` (`parseStories`); verify with `test/lib/stories.test.js` on fixtures: the two-story example from docs/quick-start.md gives IDs `add-csv-export.endpoint` and `add-csv-export.button` with paths, depends and acceptance; a single group without `Story` gets the change name as ID; checked and unchecked boxes are read; a checkbox before the first `##` is returned as outside any group; this change's own `tasks.md` parses into seven stories

## 4. Plugin manifest, marketplace and placeholder parts
Story: plugin-shell
Paths: .claude-plugin/**, plugin/.claude-plugin/**, plugin/commands/**, plugin/skills/**, plugin/agents/**, plugin/hooks/**, test/packaging/**
Depends: hook-lib
Acceptance: `claude --plugin-dir plugin` lists `/bobbin:setup`, `/bobbin:run`, `/bobbin:report` and the agent `bobbin:bobbin-worker`

- [x] 4.1 Add `plugin/.claude-plugin/plugin.json` (name `bobbin`, version `0.1.0`) and the root `.claude-plugin/marketplace.json` (marketplace `bobbin`, plugin source `./plugin`); verify `claude plugin validate .` and `claude plugin validate plugin` report no errors
- [x] 4.2 Add placeholder commands `setup`, `run`, `report`, skills `bobbin-scan`, `planning`, `conductor`, and agent `bobbin-worker`, each with valid frontmatter and a body naming the spec that will implement it; verify in a scratch git repo with `claude -p --plugin-dir <abs path>/plugin "/bobbin:report demo"` that the command is found and answers with its placeholder text
- [x] 4.3 Add `plugin/hooks/hooks.json` registering `verify-gate.js` on `SubagentStop`, `worker-guard.js` on `PreToolUse` with matcher `Bash`, and `archive-gate.js` on `UserPromptSubmit`, each as `node "${CLAUDE_PLUGIN_ROOT}/hooks/<name>.js"`; each script reads its input with `lib/input.js` and exits 0. Verify with `test/packaging/hooks.test.js` that each script, fed sample hook JSON on stdin with no `node_modules` anywhere, exits 0 with empty stderr, and with a headless `claude -p --plugin-dir` run in a scratch repo that runs one Bash command and finishes without hook errors
- [x] 4.4 Add `test/packaging/inventory.test.js` that scans `plugin/` and fails on any `.sh` or `.ps1` file, any `package.json` or `node_modules`, or a missing inventory part; verify `node --test test/packaging` passes

## 5. Installer core
Story: installer-core
Paths: install/install.js, test/install/**
Depends: lists
Acceptance: `node install/install.js --check` changes nothing and exits non-zero when a required item is missing

- [x] 5.1 Implement the check list, version comparison and report table in `install/install.js` with all side effects behind an injected `env`; verify with `test/install/checks.test.js` that every item ready gives an all-ready table and exit 0, and Node below `tested-versions.json` is reported as too old with both versions
- [x] 5.2 Implement the `run(argv)` helper (argument arrays; `cmd.exe /d /s /c` with quoting only for `.cmd`/`.bat` shims on Windows); verify with `test/install/run.test.js` for the quoting rules and, on the current OS, that `run(["npm", "--version"])` succeeds
- [x] 5.3 Implement consent, `--yes`, `--check`, install-then-recheck and failure handling for OpenSpec CLI, OpenSpec skills (in a fresh temp directory) and the Bobbin plugin (`claude plugin marketplace add <repo root>`, `claude plugin install bobbin@bobbin`); verify with `test/install/install.test.js` using fakes: approved `openspec` install runs the exact `npm install -g @fission-ai/openspec@2.4.1` and re-checks; `--check` runs no install command and gives the same exit code; a failing command is shown with its output and the item stays missing; a second run on a ready machine installs nothing
- [x] 5.4 Implement the loud summary block, the missing-Claude-Code stop with its link, and optional companions that never affect the exit code; verify with tests: plugin missing shows both `claude plugin` commands and exit code is non-zero; an absent optional companion (fake list) is shown as optional and the exit code stays 0
- [x] 5.5 Parse `claude plugin list` in one function with a fixture captured from the real output of the installed Claude Code; verify with a test against that fixture, and run `node install/install.js --check` on this machine and confirm the table matches reality

## 6. Installer bootstraps
Story: bootstraps
Paths: install/install.ps1, install/install.sh, test/install/bootstrap.test.js
Depends: installer-core
Acceptance: `install/install.ps1 --check` hands over to install.js with the same arguments

- [x] 6.1 Write `install/install.ps1`: read the minimum Node version from `plugin/tested-versions.json`, check Git and Node, offer `winget` installs (ask, `--yes`, nothing under `--check`), refresh `PATH`, then run `node install/install.js` with the same arguments and its exit code; verify on Windows that `.\install\install.ps1 --check` prints the install.js table and returns its exit code
- [x] 6.2 Write `install/install.sh` (POSIX sh): same flow with `brew` on macOS and `apt-get` or `dnf` on Linux, a by-hand message and continue when neither exists, and a loud line with the nodejs.org link when the installed Node is still too old; verify with `sh -n install/install.sh`, and `sh install/install.sh --check` in Git Bash on Windows and on any available macOS or Linux machine
- [x] 6.3 Add `test/install/bootstrap.test.js` that checks both scripts pass `--check` and `--yes` through and contain no hard-coded Node version; verify `node --test test/install` passes

## 7. Integration check and docs
Story: integration
Paths: README.md, docs/quick-start.md, docs/design.md
Depends: plugin-shell, readers, installer-core, bootstraps

- [x] 7.1 Run `node --test` from the repo root with no `node_modules` present; verify every test passes
- [x] 7.2 On this machine, install with `.\install\install.ps1 --yes` from a clean plugin state, then confirm `claude plugin list` shows `bobbin@bobbin` enabled and a second `.\install\install.ps1` run reports everything ready and installs nothing
- [x] 7.3 Update README.md, docs/quick-start.md and docs/design.md where the implementation settled details (marketplace `bobbin@bobbin` from a local path, the placeholder status of the parts, how to run the tests); verify every command shown in the changed sections runs as written
