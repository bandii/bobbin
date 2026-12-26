Saved on 2026-12-26

# Bobbin run report: compact-between-steps

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| compact-between-steps.pause-line | done | 1 | sonnet | no | 0 | 0 | 4m 29s |
| compact-between-steps.claude-compact | done | 1 | sonnet | no | 0 | 0 | 5m 15s |
| compact-between-steps.opencode-compact | done | 1 | sonnet | no | 0 | 0 | 2m 13s |
| compact-between-steps.prompts | done | 1 | sonnet | no | 0 | not recorded | 3m 47s |
| compact-between-steps.docs | done | 1 | sonnet | no | 0 | 0 | 3m 26s |

## Totals

| Number | Value |
| --- | --- |
| Done | 5 of 5 |
| First-attempt pass rate | 100% |
| Escalation rate | 0% |
| Fix stories | 0 |
| Red-epic episodes | 0 |
| Questions | 4 |
| Sessions | 2 |

## Time

| Part | Time |
| --- | --- |
| Wall-clock time | 37m 6s |
| Waiting for the human | 22s |
| Active time | 36m 44s |
| - workers building | 16m 57s |
| - checks only (no worker running) | 17m 35s |
| - conductor alone | 2m 12s |
| Story checks (component) | 6m 54s in 4 runs, longest 2m 14s |
| Full-suite checks | 8m 2s in 5 runs, longest 1m 45s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-opus-5-6 | 66 | 15,649 | 0 | 77,864 | 2,154,135 |
| conductor | claude-sonnet-5-6 | 62 | 8,776 | 0 | 121,046 | 1,759,446 |
| conductor | total | 128 | 24,425 | 0 | 198,910 | 3,913,581 |
| workers | claude-sonnet-5-6 | 98 | 61,010 | 443,585 | 0 | 3,021,460 |
| workers | total | 98 | 61,010 | 443,585 | 0 | 3,021,460 |
| all | claude-opus-5-6 | 66 | 15,649 | 0 | 77,864 | 2,154,135 |
| all | claude-sonnet-5-6 | 160 | 69,786 | 443,585 | 121,046 | 4,780,906 |
| all | total | 226 | 85,435 | 443,585 | 198,910 | 6,935,041 |

## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 62 | 39,976 | 66,333 |
| workers | 49 | 27,107 | 70,717 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| compact-between-steps.pause-line | claude-sonnet-5-6 | 18 | 10,895 | 82,855 | 0 | 511,511 |
| compact-between-steps.pause-line | total | 18 | 10,895 | 82,855 | 0 | 511,511 |
| compact-between-steps.claude-compact | claude-sonnet-5-6 | 24 | 11,906 | 77,033 | 0 | 673,882 |
| compact-between-steps.claude-compact | total | 24 | 11,906 | 77,033 | 0 | 673,882 |
| compact-between-steps.opencode-compact | claude-sonnet-5-6 | 22 | 13,600 | 75,689 | 0 | 613,420 |
| compact-between-steps.opencode-compact | total | 22 | 13,600 | 75,689 | 0 | 613,420 |
| compact-between-steps.prompts | claude-sonnet-5-6 | 16 | 8,379 | 76,040 | 0 | 444,813 |
| compact-between-steps.prompts | total | 16 | 8,379 | 76,040 | 0 | 444,813 |
| compact-between-steps.docs | claude-sonnet-5-6 | 18 | 16,230 | 131,968 | 0 | 777,834 |
| compact-between-steps.docs | total | 18 | 16,230 | 131,968 | 0 | 777,834 |

## Missing data

- Sessions whose subagents folder is missing: b9167a29-f1bb-4f11-b9ad-c28321611ba1.

Claude Code deletes transcripts after `cleanupPeriodDays` (30 days by default). State, done count and the fix-story floor still come from `tasks.md` and git.
