Saved on 2026-12-22

# Bobbin run report: component-fixer

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| component-fixer.config | done | 1 | sonnet | no | 0 | 0 | 29s |
| component-fixer.epic-script | done | 1 | sonnet | no | 0 | not recorded | 52s |
| component-fixer.conductor-text | done | 1 | sonnet | no | 0 | not recorded | 34s |
| component-fixer.docs | done | 2 | sonnet, sonnet | no | 0 | not recorded | 5m 33s |

## Totals

| Number | Value |
| --- | --- |
| Done | 4 of 4 |
| First-attempt pass rate | 75% |
| Escalation rate | 0% |
| Fix stories | 0 |
| Red-epic episodes | 0 |
| Questions | 4 |
| Sessions | 1 |

## Time

| Part | Time |
| --- | --- |
| Wall-clock time | 17m 55s |
| Waiting for the human | 1m 14s |
| Active time | 16m 41s |
| - workers building | 2m 48s |
| - checks only (no worker running) | 11m 27s |
| - conductor alone | 2m 26s |
| Story checks (component) | 1m 8s in 1 run, longest 1m 8s |
| Full-suite checks | 1m 13s in 1 run, longest 1m 13s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-opus-5-5 | 106 | 19,340 | 0 | 91,085 | 4,141,750 |
| conductor | total | 106 | 19,340 | 0 | 91,085 | 4,141,750 |
| workers | claude-sonnet-5-5 | 66 | 19,591 | 194,892 | 0 | 1,224,533 |
| workers | total | 66 | 19,591 | 194,892 | 0 | 1,224,533 |
| all | claude-opus-5-5 | 106 | 19,340 | 0 | 91,085 | 4,141,750 |
| all | claude-sonnet-5-5 | 66 | 19,591 | 194,892 | 0 | 1,224,533 |
| all | total | 172 | 38,931 | 194,892 | 91,085 | 5,366,283 |

## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 51 | 43,949 | 82,999 |
| workers | 33 | 30,984 | 43,015 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| component-fixer.config | claude-sonnet-5-5 | 16 | 3,534 | 49,949 | 0 | 301,954 |
| component-fixer.config | total | 16 | 3,534 | 49,949 | 0 | 301,954 |
| component-fixer.epic-script | claude-sonnet-5-5 | 16 | 6,823 | 52,691 | 0 | 367,843 |
| component-fixer.epic-script | total | 16 | 6,823 | 52,691 | 0 | 367,843 |
| component-fixer.conductor-text | claude-sonnet-5-5 | 10 | 3,066 | 30,672 | 0 | 158,215 |
| component-fixer.conductor-text | total | 10 | 3,066 | 30,672 | 0 | 158,215 |
| component-fixer.docs | claude-sonnet-5-5 | 24 | 6,168 | 61,580 | 0 | 396,521 |
| component-fixer.docs | total | 24 | 6,168 | 61,580 | 0 | 396,521 |
