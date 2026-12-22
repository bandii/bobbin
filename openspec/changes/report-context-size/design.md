# Design

## Context

See proposal.md for the problem. The current code:

- `sumUsage(entries)` in `plugin/lib/transcripts.js` keeps the last `usage` per `message.id` and adds the tokens per model. `summarize()` returns `{start, end, usage}` for a transcript. The conductor session and each worker transcript go through it.
- `report.js` adds the usage of all sessions into `tokens.conductor`, `tokens.workers` and `tokens.all`.
- `report-markdown.js` renders the `## Tokens` section and `## Tokens per story`.

## Goals / Non-Goals

**Goals:**
- Show the size of the context that each call re-reads, so the user sees the fixed cost of a heavy session.
- Point to the fix in one line.

**Non-Goals:**
- Naming which plugin or MCP server makes the context large. The transcript does not show the parts of the context.
- Changing Claude Code settings, or suggesting a settings file. Bobbin never writes Claude Code settings.
- A per-story context table. The worker total is enough to see the pattern.

## Decisions

**Context of a call.** `input_tokens + cache_creation_input_tokens + cache_read_input_tokens` of the last `usage` per `message.id`. This is the prompt size of that call. Output tokens are not part of it.

**Smallest, not first.** The smallest context of a session is the fixed part: system prompt, tools and skill list. The first call can be larger, for example when the session starts with a long prompt. A compacted session can only get smaller down to this fixed part.

- Alternative: the first call. Rejected for the reason above.

**Data.** `summarize()` also returns `context: {calls, min, sum}`. `report.js` adds these up per role: `calls` and `sum` add, `min` takes the smallest. The average is `sum / calls`, rounded to whole tokens.

**Rendering.** A new section after `## Tokens`:

```markdown
## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 31 | 82,114 | 86,402 |
| workers | 14 | 48,903 | 55,120 |

Each conductor step re-reads at least 82,114 tokens. Turn off plugins and MCP servers that this run does not need (`/plugin`, `/mcp`), then start a new session for the next run.
```

- The tip appears only when the smallest conductor context is above `CONTEXT_TIP = 50000`, a constant in `report-markdown.js`.
- 50,000 is about twice a plain Claude Code session. It is a guess. The spec names the number, so a new threshold needs a spec change.
- Without sessions, the cells show `missing` and the tip is left out.

## Risks / Trade-offs

- [The threshold is wrong for some setups] → The table shows the numbers in every case. The tip is only a hint.
- [Workers inherit the session's MCP tools, so a worker context is large too] → The worker row shows it. The same tip helps both.
- [`epic-land` changes the same files] → Run this change first, and merge its epic into the main branch before `/bobbin:run epic-land` starts. Each change gets its own epic branch from the main branch, so only that merge brings this work into the second run. A first run here also gives `epic-land` a "before" number for the context section.

## Manual checks

Run these after the epic is merged and before the archive. Use a stable copy of the plugin, not a worktree.

1. In this repository, run `claude -p "/bobbin:report installer-keeps-newer-openspec" --plugin-dir <stable copy>`. Confirm that the section "Context per step" shows a conductor row with a call count above 10 and a smallest context above 50,000, and that the tip names `/plugin` and `/mcp`. If the transcripts are gone, use any change with a run in the last 30 days.
