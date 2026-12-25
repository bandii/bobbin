Saved on 2026-12-25

# Bobbin run report: opencode-model-overrides

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| opencode-model-overrides.opencode-config | done | 1 | sonnet | no | 0 | not recorded | 1m 48s |
| opencode-model-overrides.config-models | done | 0 | n/a | no | 0 | not recorded | n/a |
| opencode-model-overrides.host-resolution | done | 1 | sonnet | no | 0 | not recorded | 1m 12s |
| opencode-model-overrides.dispatch-models | done | 2 | sonnet, sonnet | no | 0 | not recorded | 1m 35s |
| opencode-model-overrides.docs | done | 1 | sonnet | no | 0 | not recorded | 2m 23s |

## Totals

| Number | Value |
| --- | --- |
| Done | 5 of 5 |
| First-attempt pass rate | 75% |
| Escalation rate | 0% |
| Fix stories | 0 |
| Red-epic episodes | 0 |
| Questions | 8 |
| Sessions | 1 |

## Time

| Part | Time |
| --- | --- |
| Wall-clock time | 28m 17s |
| Waiting for the human | 7m 11s |
| Active time | 21m 6s |
| - workers building | 6m 43s |
| - checks only (no worker running) | 11m 45s |
| - conductor alone | 2m 39s |
| Story checks (component) | none |
| Full-suite checks | 1m 20s in 1 run, longest 1m 20s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-sonnet-5-6 | 112 | 23,567 | 0 | 120,041 | 4,610,583 |
| conductor | total | 112 | 23,567 | 0 | 120,041 | 4,610,583 |
| workers | claude-sonnet-5-6 | 90 | 48,945 | 445,438 | 0 | 3,007,987 |
| workers | total | 90 | 48,945 | 445,438 | 0 | 3,007,987 |
| all | claude-sonnet-5-6 | 202 | 72,512 | 445,438 | 120,041 | 7,618,570 |
| all | total | 202 | 72,512 | 445,438 | 120,041 | 7,618,570 |

## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 54 | 40,273 | 87,606 |
| workers | 43 | 27,973 | 80,314 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| opencode-model-overrides.opencode-config | claude-sonnet-5-6 | 24 | 16,194 | 118,007 | 0 | 807,596 |
| opencode-model-overrides.opencode-config | total | 24 | 16,194 | 118,007 | 0 | 807,596 |
| opencode-model-overrides.host-resolution | claude-sonnet-5-6 | 18 | 10,285 | 93,876 | 0 | 520,503 |
| opencode-model-overrides.host-resolution | total | 18 | 10,285 | 93,876 | 0 | 520,503 |
| opencode-model-overrides.dispatch-models | claude-sonnet-5-6 | 26 | 11,143 | 105,410 | 0 | 663,549 |
| opencode-model-overrides.dispatch-models | total | 26 | 11,143 | 105,410 | 0 | 663,549 |
| opencode-model-overrides.docs | claude-sonnet-5-6 | 22 | 11,323 | 128,145 | 0 | 1,016,339 |
| opencode-model-overrides.docs | total | 22 | 11,323 | 128,145 | 0 | 1,016,339 |

## Missing data

- Done stories without a worker transcript: opencode-model-overrides.config-models.

Claude Code deletes transcripts after `cleanupPeriodDays` (30 days by default). State, done count and the fix-story floor still come from `tasks.md` and git.
