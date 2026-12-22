# Tasks

## 1. Context per step in the report

Paths: plugin/lib/transcripts.js, plugin/lib/report.js, plugin/lib/report-markdown.js, test/lib/transcripts.test.js, test/lib/report.test.js, test/lib/report-markdown.test.js
Acceptance: `/bobbin:report` shows calls, smallest context and average context for the conductor and the workers, and a tip when the smallest conductor context is above 50,000 tokens

- [ ] 1.1 In `plugin/lib/transcripts.js`, let `summarize()` also return `context: {calls, min, sum}`. Use the last `usage` per `message.id`, and count `input_tokens + cache_creation_input_tokens + cache_read_input_tokens` per call. Verify with `@report-context-size summarize counts calls and their context once per message id` in `test/lib/transcripts.test.js`: three responses of 80,000, 85,000 and 90,000 tokens, one stored as two lines, give `calls` 3, `min` 80000 and `sum` 255000.
- [ ] 1.2 In `plugin/lib/report.js`, add up `context` per role into `totals.context.conductor` and `totals.context.workers` (`calls`, `min`, `average`). Use `MISSING` when no session is found. Verify with `@report-context-size context totals add calls and keep the smallest` in `test/lib/report.test.js`, with two sessions and two workers.
- [ ] 1.3 In `plugin/lib/report-markdown.js`, render `## Context per step` after `## Tokens`, as in design.md. Add the tip when the smallest conductor context is above `CONTEXT_TIP = 50000`. Verify in `test/lib/report-markdown.test.js` with `@report-context-size context section shows the tip above 50,000`, `@report-context-size no tip at 30,000` and `@report-context-size missing sessions show missing and no tip`. Then run `node --test test/lib/*.test.js test/packaging/*.test.js`.
