# Design

## Context

`install/install.js` holds a `COMPANIONS` list. `companionItems` turns each entry into an optional summary line: "ready" when `claude plugin list --json` shows the plugin, or "optional, absent" with the text of `why`. The only entry is memsearch.

## Goals / Non-Goals

**Goals:**
- Show Compound Engineering next to memsearch, in the same way.

**Non-Goals:**
- Installing it, also with `--yes`.
- Checking its version, or whether `bun` is installed. The skills load without `bun`.
- Using its skills in Bobbin's own runs. That needs the `agent-notes` change (see the Migration Plan).

## Decisions

1. **One more list entry.** The id is `compound-engineering@compound-engineering-plugin`, and the label is `Compound Engineering plugin`. The `why` text is: "optional: skills for debugging and review that bobbin.yaml can name. Install: claude plugin marketplace add EveryInc/compound-engineering-plugin, then claude plugin install compound-engineering@compound-engineering-plugin". The marketplace source and the id were read from a working installation (version 3.32.2). No other code changes.

2. **Exact id.** A copy synced from claude.ai has the id `compound-engineering@synced`. The installer shows Compound Engineering as absent when only that copy exists. This is acceptable, because the line is optional and does not change the exit code.

## Risks / Trade-offs

- **The marketplace or the plugin gets a new name.** The shown commands then fail. → The user sees the error from `claude plugin`. Bobbin itself is not affected.

## Migration Plan

None for users. After `agent-notes` is merged, the human can add notes that name Compound Engineering skills to Bobbin's own `bobbin.yaml`. Agents do not edit that file.
