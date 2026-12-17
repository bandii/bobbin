# Design

## Context

The repository holds only docs and specs (see proposal.md, Why). The requirements are the existing `openspec/specs/installer/spec.md` and `openspec/specs/plugin-packaging/spec.md`; `docs/design.md` §3, §4, §7, §15 and §18 give the background. Facts this design builds on:

- Claude Code plugins: manifest at `<plugin>/.claude-plugin/plugin.json`; parts in `commands/*.md`, `skills/<name>/SKILL.md`, `agents/*.md`, `hooks/hooks.json`; a marketplace is `.claude-plugin/marketplace.json` at the marketplace root; hooks reference scripts through `${CLAUDE_PLUGIN_ROOT}`. Install is `claude plugin marketplace add <source>` then `claude plugin install bobbin@<marketplace>`.
- OpenSpec 2.4.1 installs its skills machine-wide with `openspec init --tools claude --scope global` (into `~/.agents/skills/`, linked into `~/.claude/skills/`).
- The repo has no git remote yet, so a marketplace source can only be a local path for now.
- Machine used to check: Windows 11, Node 24.22.1, OpenSpec 2.4.1, Claude Code 2.1.329.
- Since Node 20 (CVE-2024-27980), `child_process.spawn` refuses `.cmd`/`.bat` files on Windows without a shell; `npm`, `openspec` and often `claude` are `.cmd` shims there.

## Goals / Non-Goals

**Goals:**
- A plugin that loads with `--plugin-dir plugin` and installs from the repo's marketplace, with `claude plugin validate` clean.
- Every part from the spec's inventory present and discoverable, so later changes fill in behavior without restructuring.
- A shared hook library that later hooks (`verify-gate`, `worker-guard`, `archive-gate`) and the story validator reuse as-is.
- An installer that is testable without touching the machine.

**Non-Goals:**
- Real behavior of setup, run, report, scan, planning, conductor, worker or the three hooks (their own specs, later changes).
- The story *validator* (change-planning) and the `bobbin.yaml` *validator* (project-config). This change ships only the parsers they will use.
- A `bobbin.yaml` for this repository. It is written by `/bobbin:setup` once that exists.
- Publishing the marketplace from a remote (GitHub) source.

## Decisions

### Layout

```text
.claude-plugin/marketplace.json     marketplace "bobbin", one plugin "bobbin", source "./plugin"
plugin/
  .claude-plugin/plugin.json        name "bobbin", version 0.1.0
  commands/setup.md run.md report.md
  skills/bobbin-scan/SKILL.md  skills/planning/SKILL.md  skills/conductor/SKILL.md
  agents/bobbin-worker.md
  hooks/hooks.json  hooks/verify-gate.js  hooks/worker-guard.js  hooks/archive-gate.js
  lib/paths.js input.js bobbin-dir.js config.js stories.js models.js
  lib/vendor/js-yaml.js + LICENSE
  models.json  tested-versions.json
install/install.ps1  install/install.sh  install/install.js
test/lib/*.test.js  test/install/*.test.js  test/packaging/*.test.js
```

- Marketplace at the repo root, because `claude plugin marketplace add <repo>` looks for `.claude-plugin/marketplace.json` there, and a future GitHub source works the same way. Marketplace name and plugin name are both `bobbin`, so the install id is `bobbin@bobbin`. Alternative: marketplace inside `plugin/` — rejected, the plugin would then describe itself as a marketplace.
- Tests live in `test/`, outside `plugin/`, so they are not shipped. They run with `node --test` from the repo root; no `package.json` and no npm install. Alternative: tests next to the code in `plugin/lib/` — rejected, they would ship with the plugin.

### Placeholders for the part inventory

Commands, skills and the agent are short markdown files with valid frontmatter (`description`, and for the agent `name`, `description`, `tools`). The body says the part is not implemented yet and names the spec that will implement it. The three hook scripts read and parse their input through `lib/input.js` and exit 0, so they never block. This satisfies "Parts are discoverable" and "Runs on a fresh machine" now, and keeps hook registration (event names, matcher `Bash` for `worker-guard`) settled for later changes.

### Plain CommonJS, no build step

All plugin and installer scripts are CommonJS `.js` files run directly by Node ≥ 22.20, using only Node built-ins. Without a `package.json`, `.js` is CommonJS, so nothing has to declare a module type. Alternative: ESM plus an esbuild bundle — rejected, it adds a build step and a dev dependency for no gain at this size.

### Bundled YAML parser: vendored js-yaml

`plugin/lib/vendor/js-yaml.js` is the single-file UMD build of js-yaml 4.x, copied with its MIT license and its version noted in a header comment. It has no dependencies, works under `require`, and reports parse errors with a line number (project-config needs "reports the line"). Alternative: `yaml` (eemeli) — better spec coverage but needs bundling; alternative: a hand-written subset parser — rejected, `bobbin.yaml` uses flow maps and sequences.

`lib/config.js` exposes `loadConfig(repoRoot)` returning `{ status: "missing" }`, `{ status: "invalid", line, message }` or `{ status: "ok", data }`. It never throws for a missing or broken file. It does not validate the schema; that is project-config's validator.

### Story parser

`lib/stories.js` exposes `parseStories(changeName, tasksMarkdown)`. It splits on `##` headings and, for each group, reads the `Story`, `Paths`, `Depends` and `Acceptance` lines that come directly after the heading, the checkbox lines (with their checked state and number), and the story ID (`<change>.<key>`, or the change name for a single group without `Story`). It also returns checkbox lines found outside any group. It reports what it finds and does not judge it; the later validator applies the rules. Keeping parsing and validation apart lets the hooks, the conductor and the validator share one reader, as the spec requires.

### Path normalization

`lib/paths.js` exposes `normalizePath(p)` and `samePath(a, b)`. Output is always forward-slash. On Windows: backslashes become `/`; `/c/...` becomes `C:/...`; `/tmp/...` maps to `os.tmpdir()` (Git Bash's default `/tmp` mapping for the current user); the drive letter is upper-cased; comparison ignores case. On macOS and Linux paths are only cleaned (`path.posix.normalize`, no trailing slash) and compared as-is. Alternative: always compare case-insensitively — rejected, Linux file systems are case-sensitive.

### Hook input

`lib/input.js` exposes `readHookInput()` (reads stdin fully, parses JSON, returns an object; empty input gives `{}`) and helpers `isWorker(input)` (`agent_type === "bobbin:bobbin-worker"`). Unknown fields are kept and ignored. Paths in known fields (`cwd`, `transcript_path`) are normalized.

### `.bobbin/` folder

`lib/bobbin-dir.js` exposes `ensureBobbinDir(repoRoot, ...sub)`: creates `.bobbin/` and the subfolder, and writes `.bobbin/.gitignore` with `*` when it is missing. Every later writer (gate counters, worktrees) goes through it, so the "whatever first creates the folder" rule holds by construction.

### `models.json` and `tested-versions.json`

`models.json`: `{ "prices_date": "YYYY-MM-DD", "currency": "USD", "unit": "per_million_tokens", "models": [ { "alias": "haiku", "model": "claude-haiku-5-5", "prices": { "input", "output", "cache_write_5m", "cache_write_1h", "cache_read" } }, ... ] }` (cache writes split by duration, as the transcripts' usage reports them), array order = weakest to strongest. `lib/models.js` exposes `loadModels()`, `rank(alias)`, `stronger(a, b)` and `isKnown(alias)`. The aliases are the ones Claude Code accepts for a subagent's `model`; the prices are taken from Anthropic's pricing page on the day of implementation, not from memory.

`tested-versions.json`: `{ "openspec": "2.4.1", "node": "22.20.0" }`. Both the installer and (later) `/bobbin:setup` read it from `plugin/`.

### Installer: bootstrap scripts

`install.ps1` and `install.sh` do only what Node cannot do for itself:
1. Find the repo root from their own location and read the minimum Node version from `plugin/tested-versions.json` (PowerShell: `ConvertFrom-Json`; sh: a `sed` on the one known key).
2. Check `git` and `node` (version compare). For a missing or old one, show the command (`winget install --id Git.Git -e` / `winget install --id OpenJS.NodeJS.LTS -e`; `brew install git node`; `sudo apt-get install -y git nodejs npm` / `sudo dnf install -y git nodejs npm`), ask unless `--yes`, skip installing under `--check`. On Windows, refresh `PATH` from the registry after a winget install.
3. If Node is usable, run `node install/install.js` with the original arguments and exit with its code. If not, print the loud summary for Git/Node themselves and exit non-zero.

### Installer: `install.js`

Structure: a list of check objects `{ id, label, required, check(), fix }`, where `check()` returns `{ state: "ready" | "missing" | "other-version" | "too-old", found, expected }` and `fix` is `{ kind: "command", argv } | { kind: "link", url, text }`. The main flow: run all checks → print table → for each not-ready required item with a command fix, show the command, ask (or `--yes`, or skip under `--check`), run it, re-check → print summary block (`==== MISSING ====` style, one line per item with its fix) → exit 0 only if every required item is ready.

Items and fixes:

| Item | Check | Fix |
|---|---|---|
| Git, Node.js | `git --version`; `process.version` vs minimum | reported here too, fixed by the bootstrap |
| npm | `npm --version` | comes with Node.js; link |
| Claude Code | `claude --version` | link to the Claude Code install page; stop (no further installs that need it) |
| OpenSpec CLI | `openspec --version` vs tested | `npm install -g @fission-ai/openspec@<tested>` |
| OpenSpec skills | `~/.claude/skills/openspec-propose/SKILL.md` exists | `openspec init --tools claude --scope global`, run in a fresh temp directory so no project files are touched |
| Bobbin plugin | `claude plugin list --json` has `bobbin@bobbin` with `enabled: true` | `claude plugin marketplace add <repo root>` (skipped when `claude plugin marketplace list --json` already has `bobbin`) and `claude plugin install bobbin@bobbin`; `claude plugin enable bobbin@bobbin` when installed but disabled |
| Optional companions | from a list in `install.js` | shown as optional; never installed unless asked; never affect the exit code |

All external commands go through one `run(argv)` helper that uses `spawnSync` with an argument array. On Windows, when the resolved program is a `.cmd`/`.bat` shim, it runs `cmd.exe /d /s /c` with each argument quoted by the helper; all arguments come from the installer's own constants and paths, never from user text. All side effects (`run`, file checks, prompts, output) are passed in as one `env` object, so tests drive every scenario with fakes and never touch the machine.

An OpenSpec CLI at another version than tested is listed in the summary and offered the tested version, but does not by itself make the exit code non-zero: it works, it is only untested. Missing, too old, disabled and failed installs do.

The companion list starts empty: no companion plugin is named in the design yet. The table and summary code paths are tested with a fake list.

## Risks / Trade-offs

- [Linux distro Node.js is often older than 22.20] → the bootstrap installs it, re-checks, and when still too old prints a loud line with the nodejs.org / NodeSource link instead of claiming success.
- [`claude plugin list` output format could change] → the installer reads `--json` (available in Claude Code 2.1.329), parsing is isolated in one function, and a test fixture taken from the real output is refreshed when Claude Code changes.
- [`openspec init --scope global` may still write into its working directory] → it runs in a new temp directory that is removed afterwards.
- [Local-path marketplace pins the plugin to this checkout] → acceptable until a remote exists; switching to a GitHub source changes only the `marketplace add` argument.
- [Dogfooding with a moving plugin] → later changes load a stable copy (installed via the marketplace, or `--plugin-dir` pointing outside `.bobbin/worktrees/`), as docs/design.md §16 requires.
- [Vendored parser goes stale] → version in a header comment; one file to replace.

## Migration Plan

Nothing to migrate; all files are new. Rollback is removing the new folders. After this change: run `install/install.ps1 --check` (or `install.sh --check`) on each platform available, and install the plugin with the installer before running later changes with `/bobbin:run`.

## Open Questions

- Which optional companion plugins to name. Deferred: adding one is a data entry in `install.js`.
