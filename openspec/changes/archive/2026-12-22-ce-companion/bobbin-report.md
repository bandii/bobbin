Saved on 2026-12-22

# Bobbin run report: ce-companion

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ce-companion.installer | done | 1 | sonnet | no | 0 | not recorded | 20s |
| ce-companion.docs | done | 1 | sonnet | no | 0 | not recorded | 11s |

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
| Wall-clock time | 4m 35s |
| Waiting for the human | 0s |
| Active time | 4m 35s |
| - workers building | 31s |
| - checks only (no worker running) | 2m 49s |
| - conductor alone | 1m 15s |
| Story checks (component) | 5s in 2 runs, longest 3s |
| Full-suite checks | 2m 44s in 2 runs, longest 1m 26s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-opus-5-5 | 70 | 7,958 | 0 | 46,793 | 1,935,042 |
| conductor | total | 70 | 7,958 | 0 | 46,793 | 1,935,042 |
| workers | claude-sonnet-5-5 | 22 | 3,744 | 48,759 | 0 | 333,489 |
| workers | total | 22 | 3,744 | 48,759 | 0 | 333,489 |
| all | claude-opus-5-5 | 70 | 7,958 | 0 | 46,793 | 1,935,042 |
| all | claude-sonnet-5-5 | 22 | 3,744 | 48,759 | 0 | 333,489 |
| all | total | 92 | 11,702 | 48,759 | 46,793 | 2,268,531 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| ce-companion.installer | claude-sonnet-5-5 | 14 | 2,376 | 26,083 | 0 | 223,057 |
| ce-companion.installer | total | 14 | 2,376 | 26,083 | 0 | 223,057 |
| ce-companion.docs | claude-sonnet-5-5 | 8 | 1,368 | 22,676 | 0 | 110,432 |
| ce-companion.docs | total | 8 | 1,368 | 22,676 | 0 | 110,432 |
