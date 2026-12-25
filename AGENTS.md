# Rules for agents in this repository

Bobbin ships for two hosts. `plugin/` is the Claude Code plugin and the baseline. `export/opencode/` is the OpenCode package.

## Keep the prompt twins in step

Every prompt in `plugin/commands/`, `plugin/skills/` and `plugin/agents/` has a twin at the same path in `export/opencode/`. When you change one of them:

1. Make the same change in the twin, in the words of its host. For example, `AskUserQuestion` in Claude Code is the `question` tool in OpenCode. When the twin needs no change, say so.
2. When you changed the Claude prompt, update its fingerprint in `test/export/prompt-fingerprints.json`. The failing test shows the new value. Do this only after step 1.

Code is different: fix shared code only in `plugin/lib/` and `plugin/scripts/`. The export copies it when it is packed.

The other constraints are in `openspec/config.yaml` and `docs/design.md`.
