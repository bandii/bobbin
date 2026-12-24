Saved on 2026-12-24

# Bobbin run report: setup-standalone-openspec

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| setup-standalone-openspec | done | 1 | sonnet | no | 0 | 0 | 50s |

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
| Wall-clock time | 4m 5s |
| Waiting for the human | 0s |
| Active time | 4m 5s |
| - workers building | 50s |
| - checks only (no worker running) | 2m 55s |
| - conductor alone | 20s |
| Story checks (component) | 1m 12s in 1 run, longest 1m 12s |
| Full-suite checks | 1m 41s in 1 run, longest 1m 41s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-sonnet-5-6 | 32 | 3,974 | 0 | 40,076 | 729,087 |
| conductor | total | 32 | 3,974 | 0 | 40,076 | 729,087 |
| workers | claude-sonnet-5-6 | 14 | 3,887 | 37,608 | 0 | 220,913 |
| workers | total | 14 | 3,887 | 37,608 | 0 | 220,913 |
| all | claude-sonnet-5-6 | 46 | 7,861 | 37,608 | 40,076 | 950,000 |
| all | total | 46 | 7,861 | 37,608 | 40,076 | 950,000 |

## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 15 | 39,068 | 51,280 |
| workers | 7 | 26,000 | 36,934 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| setup-standalone-openspec | claude-sonnet-5-6 | 14 | 3,887 | 37,608 | 0 | 220,913 |
| setup-standalone-openspec | total | 14 | 3,887 | 37,608 | 0 | 220,913 |
