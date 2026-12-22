Saved on 2026-12-22

# Bobbin run report: report-context-size

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| report-context-size | done | 1 | sonnet | no | 0 | not recorded | 1s |

## Totals

| Number | Value |
| --- | --- |
| Done | 1 of 1 |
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
| Waiting for the human | 3m 5s |
| Active time | 3m 41s |
| - workers building | 0s |
| - checks only (no worker running) | 2m 47s |
| - conductor alone | 54s |
| Story checks (component) | 1m 25s in 1 run, longest 1m 25s |
| Full-suite checks | 1m 22s in 1 run, longest 1m 22s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-sonnet-5-6 | 44 | 5,558 | 0 | 43,970 | 1,157,844 |
| conductor | total | 44 | 5,558 | 0 | 43,970 | 1,157,844 |
| workers | claude-sonnet-5-6 | 18 | 10,662 | 86,810 | 0 | 654,489 |
| workers | total | 18 | 10,662 | 86,810 | 0 | 654,489 |
| all | claude-sonnet-5-6 | 62 | 16,220 | 86,810 | 43,970 | 1,812,333 |
| all | total | 62 | 16,220 | 86,810 | 43,970 | 1,812,333 |

## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 21 | 42,395 | 57,231 |
| workers | 9 | 30,144 | 82,369 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| report-context-size | claude-sonnet-5-6 | 18 | 10,662 | 86,810 | 0 | 654,489 |
| report-context-size | total | 18 | 10,662 | 86,810 | 0 | 654,489 |
