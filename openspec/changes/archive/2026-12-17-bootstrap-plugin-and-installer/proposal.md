# Proposal

## Why

Bobbin has a design and specs but no code yet, so nothing can be installed, loaded or used to build the rest of Bobbin. The `installer` and `plugin-packaging` specs are the foundation every other capability sits on: the plugin folder, its manifest and marketplace, the shared hook library, the version and model lists, and the scripts that prepare a machine. Building them first gives a loadable plugin that later changes can be run with (dogfooding), and an installer that sets up a machine for it.

## What Changes

- Add the plugin folder `plugin/` with its manifest, so Claude Code loads it with `--plugin-dir` and installs it from a marketplace.
- Add a marketplace file at the repository root that publishes the plugin under the name `bobbin`.
- Add the full part inventory as **placeholders**: the commands `/bobbin:setup`, `/bobbin:run`, `/bobbin:report`, the skills `bobbin-scan`, `planning`, `conductor`, the agent `bobbin-worker`, and hook registrations for `verify-gate`, `worker-guard` and `archive-gate`. Each placeholder is discoverable and says which spec will implement it; the hook scripts start, read their input with the shared library and let every call pass. Their real behavior comes in later changes (`project-setup`, `epic-execution`, `verify-gate`, `worker-guard`, `archive-gate`, `run-report`, ...).
- Add the shared hook library in `plugin/lib/`: path and hook-input normalization, the `.bobbin/` folder helper (creates `.bobbin/.gitignore` with `*`), a bundled YAML parser and `bobbin.yaml` loader, a `tasks.md` story parser (the parser the later story validator will use), and a `models.json` reader.
- Add `plugin/models.json` (model aliases from weakest to strongest, prices per token type, price date) and `plugin/tested-versions.json` (tested OpenSpec version, minimum Node.js version).
- Add the installer: `install/install.ps1` (Windows) and `install/install.sh` (macOS, Linux) as small bootstraps for Git and Node.js, and `install/install.js` for all other checks and installs, with `--check` and `--yes`, consent per install, a loud summary and a non-zero exit code when something required is missing.
- Add automated tests run with Node's built-in test runner (`node --test`), with no npm dependencies.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. This change implements the existing `installer` and `plugin-packaging` specs as written; no requirement changes. The change therefore sets `skip_specs: true`. Where the specs leave details open (marketplace name and location, how OpenSpec's skills are installed, how optional companions are listed), `design.md` records the choice.

## Impact

- New folders: `plugin/`, `install/`, `.claude-plugin/` (marketplace at the repo root) and `test/` (tests for the plugin library and the installer, kept out of the shipped plugin).
- New vendored third-party code: one YAML parser file under `plugin/lib/vendor/` with its license.
- No runtime npm dependencies; no `package.json` is needed to run the hooks.
- `README.md` and `docs/quick-start.md` already describe the installer; they get only small corrections if the implementation differs (for example the marketplace source).
- Bootstrap note: this change cannot run under `/bobbin:run`, because the plugin it builds does not exist yet. It is applied with `/openspec-apply-change`. Its `tasks.md` still uses the story format, so the layout is ready for later changes, which will be run with `/bobbin:run` from a stable copy of the plugin built here.
