# Proposal

## Why

When `bobbin.yaml` exists, `bobbin-scan` validates the fresh proposal, not the file it is about to write. A merge error shows up only after the Edit, when the skill may not change the file again. A new block that depends on an existing component even fails the fresh check, although the merged file is valid. And Claude Code's shell check refuses the `validate --stdin` heredoc for flow-style YAML, such as `{ name: test, cmd: [...] }` (docs/design.md, headless scan test of 2026-12-20). The flow-style check of the `components:` map also depends on the model's eye.

## What Changes

- For an existing `bobbin.yaml`, the skill validates the merged text before it shows the addition. The merged text is the file plus the new component blocks. It writes nothing when that check fails.
- **BREAKING (internal):** `scan.js validate --stdin` is replaced by `validate --file <path>` for a scratch file inside `.bobbin/`. The skill writes the YAML there with the Write tool, so no heredoc and no shell check are involved. The call is the same in Bash and PowerShell.
- `detect` reports the style of the existing `components:` map (`block` or `flow`). The skill reads that value and does not judge the style by eye.
- For a new file, the skill still validates the whole proposal before it shows it, now through the scratch file.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `project-scan`: the check before the review covers the merged text for an existing file and accepts any YAML style. A flow-style `components:` map stops the edit, based on a style that the scan reports.

## Impact

- `plugin/scripts/scan.js` and `plugin/lib/scan.js`: `validate --file`, `.bobbin/` left out of the tracked files, and `existing.componentsStyle` in `detect`.
- `plugin/skills/bobbin-scan/SKILL.md`: script calls, steps 1, 4 and 7, and "Writing the file".
- `docs/design.md` §5.2 and the open item of the headless scan test.
- Tests: `test/lib/scan.test.js`, `test/packaging/scan.test.js`, `test/packaging/scan-skill.test.js`.
- No change to `bobbin.yaml`, the config validator or other skills.
