# Proposal

## Why

One change often fills one long session: planning, the run, the review and the archive. Every later call reads that whole history again. In this repository, the calls after the last worker used 89 of 189 million tokens, about 123,000 per call. The user can type `/compact` or open a new session, but must know when that is safe.

Bobbin knows when it is safe: when it has finished a step and waits for the human.

## What Changes

- `/bobbin:go` ends its turn at two pause points, instead of keeping a question open:
  - **Plan written:** the plan is valid and waits for your commit.
  - **Epic ready:** all stories are merged into the epic branch, and it waits for your review and merge.
- At a pause point, the last line names the command to continue with. When compaction is on, it also says that it is safe to compact.
- Bobbin then compacts the session by itself, in Claude Code and in OpenCode. On an older host nothing happens, and the line still tells the user what to type.
- `/bobbin:go` saves the report at "epic ready", before the compaction. The archive step keeps that file.
- When the host compacts in the middle of a run, Bobbin tells it what to keep, such as attempts and held stories.
- `compact: false` in `bobbin.yaml` switches the automatic compaction off.
- **BREAKING:** the answers "I committed, continue here" and "I merged it, archive now" are gone. The user types `/bobbin:go <change>` instead.

Compaction only saves tokens. `/bobbin:go` never waits for it and never reads the next step from the summary.

## Capabilities

### New Capabilities

- `session-compaction`: when Bobbin compacts a session, what it keeps, and what happens when the compaction fails or is interrupted.

### Modified Capabilities

- `guided-flow`: the commit and review steps end the call, and the report is saved at the review step.
- `project-config`: the new setting `compact`.
- `plugin-packaging`: the plugin contains one hooks module, which older versions of Claude Code ignore.

## Impact

- New: `plugin/lib/pause.js`, `plugin/hooks/compact.js` and `export/opencode/lib/compact.js`.
- Changed: `plugin/lib/go.js`, `plugin/lib/validate-config.js`, `plugin/hooks/hooks.json` and `export/opencode/index.ts`.
- Prompts with their twins: `commands/go.md` and `skills/conductor/SKILL.md`.
- Documentation: `docs/`, `README.md`, `export/opencode/README.md` and `openspec/config.yaml`.
- No new dependency, no state file and no change to the user's settings.
- Anthropic's plugin directory has its own rules for hooks modules. See the risks in design.md.
