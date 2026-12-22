Saved on 2026-12-22

# Bobbin run report: epic-land

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| epic-land.land-script | done | 1 | sonnet | no | 0 | not recorded | 3m 42s |
| epic-land.conductor-land | done | 1 | sonnet | no | 0 | not recorded | 2m 5s |
| epic-land.report-land | done | 1 | sonnet | no | 0 | not recorded | 3m 31s |

## Totals

| Number | Value |
| --- | --- |
| Done | 3 of 3 |
| First-attempt pass rate | 100% |
| Escalation rate | 0% |
| Fix stories | 0 |
| Red-epic episodes | 0 |
| Questions | 2 |
| Sessions | 1 |

## Time

| Part | Time |
| --- | --- |
| Wall-clock time | 15m 56s |
| Waiting for the human | 0s |
| Active time | 15m 56s |
| - workers building | 5m 48s |
| - checks only (no worker running) | 8m 51s |
| - conductor alone | 1m 17s |
| Story checks (component) | 4m 41s in 3 runs, longest 1m 59s |
| Full-suite checks | 4m 8s in 3 runs, longest 1m 53s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-sonnet-5-6 | 98 | 17,316 | 0 | 82,332 | 3,704,024 |
| conductor | total | 98 | 17,316 | 0 | 82,332 | 3,704,024 |
| workers | claude-sonnet-5-6 | 60 | 44,226 | 254,870 | 0 | 1,884,402 |
| workers | total | 60 | 44,226 | 254,870 | 0 | 1,884,402 |
| all | claude-sonnet-5-6 | 158 | 61,542 | 254,870 | 82,332 | 5,588,426 |
| all | total | 158 | 61,542 | 254,870 | 82,332 | 5,588,426 |

## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 47 | 43,010 | 80,563 |
| workers | 30 | 30,081 | 71,311 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| epic-land.land-script | claude-sonnet-5-6 | 16 | 18,365 | 95,333 | 0 | 458,970 |
| epic-land.land-script | total | 16 | 18,365 | 95,333 | 0 | 458,970 |
| epic-land.conductor-land | claude-sonnet-5-6 | 18 | 9,702 | 53,378 | 0 | 444,911 |
| epic-land.conductor-land | total | 18 | 9,702 | 53,378 | 0 | 444,911 |
| epic-land.report-land | claude-sonnet-5-6 | 26 | 16,159 | 106,159 | 0 | 980,521 |
| epic-land.report-land | total | 26 | 16,159 | 106,159 | 0 | 980,521 |
