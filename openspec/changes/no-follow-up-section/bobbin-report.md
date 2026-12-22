Saved on 2026-12-22

# Bobbin run report: no-follow-up-section

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| no-follow-up-section.story-rule | done | 1 | sonnet | no | 0 | not recorded | 18s |
| no-follow-up-section.not-a-story | done | 1 | sonnet | no | 0 | not recorded | 42s |

## Totals

| Number | Value |
| --- | --- |
| Done | 2 of 2 |
| First-attempt pass rate | 100% |
| Escalation rate | 0% |
| Fix stories | 0 |
| Red-epic episodes | 0 |
| Questions | 2 |
| Sessions | 1 |

## Time

| Part | Time |
| --- | --- |
| Wall-clock time | 6m 46s |
| Waiting for the human | 0s |
| Active time | 6m 46s |
| - workers building | 42s |
| - checks only (no worker running) | 5m 30s |
| - conductor alone | 34s |
| Story checks (component) | 2m 48s in 2 runs, longest 1m 25s |
| Full-suite checks | 3m 2s in 2 runs, longest 1m 32s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-sonnet-5-6 | 68 | 9,131 | 0 | 62,766 | 2,195,270 |
| conductor | total | 68 | 9,131 | 0 | 62,766 | 2,195,270 |
| workers | claude-sonnet-5-6 | 26 | 7,756 | 89,959 | 0 | 548,925 |
| workers | total | 26 | 7,756 | 89,959 | 0 | 548,925 |
| all | claude-sonnet-5-6 | 94 | 16,887 | 89,959 | 62,766 | 2,744,195 |
| all | total | 94 | 16,887 | 89,959 | 62,766 | 2,744,195 |

## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 32 | 42,981 | 70,566 |
| workers | 13 | 29,767 | 49,147 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| no-follow-up-section.story-rule | claude-sonnet-5-6 | 12 | 2,449 | 37,151 | 0 | 230,447 |
| no-follow-up-section.story-rule | total | 12 | 2,449 | 37,151 | 0 | 230,447 |
| no-follow-up-section.not-a-story | claude-sonnet-5-6 | 14 | 5,307 | 52,808 | 0 | 318,478 |
| no-follow-up-section.not-a-story | total | 14 | 5,307 | 52,808 | 0 | 318,478 |
