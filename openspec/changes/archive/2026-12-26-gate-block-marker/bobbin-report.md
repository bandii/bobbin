Saved on 2026-12-26

# Bobbin run report: gate-block-marker

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| gate-block-marker.marker | done | 1 | sonnet | no | 0 | 0 | 3m 46s |
| gate-block-marker.opencode | done | 1 | sonnet | no | 0 | 0 | 1m 1s |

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
| Wall-clock time | 14m 1s |
| Waiting for the human | 0s |
| Active time | 14m 1s |
| - workers building | 4m 48s |
| - checks only (no worker running) | 8m 20s |
| - conductor alone | 53s |
| Story checks (component) | 3m 55s in 2 runs, longest 2m 9s |
| Full-suite checks | 4m 20s in 2 runs, longest 2m 47s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-sonnet-5-6 | 44 | 7,227 | 0 | 120,227 | 1,103,358 |
| conductor | total | 44 | 7,227 | 0 | 120,227 | 1,103,358 |
| workers | claude-sonnet-5-6 | 34 | 14,478 | 169,204 | 0 | 950,358 |
| workers | total | 34 | 14,478 | 169,204 | 0 | 950,358 |
| all | claude-sonnet-5-6 | 78 | 21,705 | 169,204 | 120,227 | 2,053,716 |
| all | total | 78 | 21,705 | 169,204 | 120,227 | 2,053,716 |

## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 21 | 39,972 | 58,268 |
| workers | 16 | 27,639 | 69,975 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| gate-block-marker.marker | claude-sonnet-5-6 | 18 | 7,389 | 87,374 | 0 | 467,553 |
| gate-block-marker.marker | total | 18 | 7,389 | 87,374 | 0 | 467,553 |
| gate-block-marker.opencode | claude-sonnet-5-6 | 16 | 7,089 | 81,830 | 0 | 482,805 |
| gate-block-marker.opencode | total | 16 | 7,089 | 81,830 | 0 | 482,805 |
