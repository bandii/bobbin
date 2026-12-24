Saved on 2026-12-24

# Bobbin run report: prose-needs-no-test

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| prose-needs-no-test.prose-no-test | done | 2 | sonnet, sonnet | no | 0 | not recorded | 7m 34s |

## Totals

| Number | Value |
| --- | --- |
| Done | 1 of 1 |
| First-attempt pass rate | 0% |
| Escalation rate | 0% |
| Fix stories | 0 |
| Red-epic episodes | 0 |
| Questions | 3 |
| Sessions | 1 |

## Time

| Part | Time |
| --- | --- |
| Wall-clock time | 12m 52s |
| Waiting for the human | 2m 39s |
| Active time | 10m 12s |
| - workers building | 4m 44s |
| - checks only (no worker running) | 4m 32s |
| - conductor alone | 56s |
| Story checks (component) | none |
| Full-suite checks | none |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-sonnet-5-6 | 50 | 9,536 | 0 | 59,659 | 1,458,900 |
| conductor | total | 50 | 9,536 | 0 | 59,659 | 1,458,900 |
| workers | claude-sonnet-5-6 | 36 | 16,391 | 152,632 | 0 | 1,082,602 |
| workers | total | 36 | 16,391 | 152,632 | 0 | 1,082,602 |
| all | claude-sonnet-5-6 | 86 | 25,927 | 152,632 | 59,659 | 2,541,502 |
| all | total | 86 | 25,927 | 152,632 | 59,659 | 2,541,502 |

## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 24 | 39,066 | 63,275 |
| workers | 18 | 26,323 | 68,626 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| prose-needs-no-test.prose-no-test | claude-sonnet-5-6 | 36 | 16,391 | 152,632 | 0 | 1,082,602 |
| prose-needs-no-test.prose-no-test | total | 36 | 16,391 | 152,632 | 0 | 1,082,602 |
