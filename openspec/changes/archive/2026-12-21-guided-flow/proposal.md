# Proposal

## Why

The `guided-flow` spec defines `/bobbin:go`, but the plugin does not have it yet. Users must remember five steps in the right order: propose, commit, run, review, archive. Setup, the quick start and the `archive-gate` messages already tell users to call `/bobbin:go`, so today these hints point to a command that does not exist.

## What Changes

- Add the command `/bobbin:go [change | file | text]` to the plugin. Each call finds where the change stands, does the next step and stops where the human must act.
- Add an internal go script. It reads OpenSpec folders, `tasks.md` and git, prints the next step of a change as one JSON line, and changes no file. It reuses the story validator, the git helpers and the archive check of `archive-gate`. It does not copy them.
- The command calls existing parts for each step:
  - OpenSpec's `openspec-propose` and `openspec-archive-change` skills
  - the `bobbin:planning` skill and the `bobbin:conductor` skill (the `/bobbin:run` flow)
  - the report script with `--save`
- The command never commits and never merges. In a headless session it stops at the first question with a summary.
- Update `docs/design.md` (§7 and §8.2) to name the go script.

## Capabilities

### New Capabilities

None. The behavior is already in `openspec/specs/guided-flow/spec.md`, and this change implements it without changes.

### Modified Capabilities

- `plugin-packaging`: add a requirement for the go script, next to the stories script and the epic script.

## Impact

- New files: `plugin/commands/go.md`, `plugin/scripts/go.js`, `plugin/lib/go.js`, and their tests in `test/lib/` and `test/packaging/`.
- Changed: `test/packaging/inventory.test.js` (new required parts) and `docs/design.md`.
- No change to the conductor, the planning skill, `archive-gate`, the epic script or `bobbin.yaml`.
- Companions: the command needs the OpenSpec skills `openspec-propose` and `openspec-archive-change` (OpenSpec 2.4.1, see `plugin/tested-versions.json`). When one is missing, it names the skill and points to the installer.
