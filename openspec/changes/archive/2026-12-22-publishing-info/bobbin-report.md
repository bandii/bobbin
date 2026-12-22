Saved on 2026-12-22

# Bobbin run report: publishing-info

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| publishing-info.privacy-file | done | 1 | sonnet | no | 0 | 0 | 1m 27s |
| publishing-info.manifest-links | done | 1 | sonnet | no | 0 | not recorded | 29s |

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
| Wall-clock time | 7m 20s |
| Waiting for the human | 0s |
| Active time | 7m 20s |
| - workers building | 1m 56s |
| - checks only (no worker running) | 4m 49s |
| - conductor alone | 35s |
| Story checks (component) | 1m 1s in 1 run, longest 1m 1s |
| Full-suite checks | 1m 6s in 1 run, longest 1m 6s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-sonnet-5-6 | 52 | 8,772 | 0 | 59,508 | 1,547,384 |
| conductor | total | 52 | 8,772 | 0 | 59,508 | 1,547,384 |
| workers | claude-sonnet-5-6 | 38 | 18,040 | 168,230 | 0 | 1,270,032 |
| workers | total | 38 | 18,040 | 168,230 | 0 | 1,270,032 |
| all | claude-sonnet-5-6 | 90 | 26,812 | 168,230 | 59,508 | 2,817,416 |
| all | total | 90 | 26,812 | 168,230 | 59,508 | 2,817,416 |

## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 24 | 42,396 | 66,956 |
| workers | 19 | 29,771 | 75,700 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| publishing-info.privacy-file | claude-sonnet-5-6 | 22 | 14,362 | 136,498 | 0 | 986,680 |
| publishing-info.privacy-file | total | 22 | 14,362 | 136,498 | 0 | 986,680 |
| publishing-info.manifest-links | claude-sonnet-5-6 | 16 | 3,678 | 31,732 | 0 | 283,352 |
| publishing-info.manifest-links | total | 16 | 3,678 | 31,732 | 0 | 283,352 |
