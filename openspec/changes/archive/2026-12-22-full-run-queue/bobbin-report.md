Saved on 2026-12-22

# Bobbin run report: full-run-queue

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| full-run-queue.lock-lib | done | 2 | sonnet, sonnet | no | 0 | not recorded | 4m 16s |
| full-run-queue.tier3-lock | done | 1 | sonnet | no | 0 | not recorded | 1m 19s |
| full-run-queue.conductor-text | done | 1 | sonnet | no | 0 | 0 | 33s |
| full-run-queue.docs | done | 1 | sonnet | no | 0 | not recorded | 27s |
| full-run-queue.retag | done | 1 | sonnet | no | 0 | not recorded | 53s |

## Totals

| Number | Value |
| --- | --- |
| Done | 5 of 5 |
| First-attempt pass rate | 80% |
| Escalation rate | 0% |
| Fix stories | 0 |
| Red-epic episodes | 0 |
| Questions | 6 |
| Sessions | 1 |

## Time

| Part | Time |
| --- | --- |
| Wall-clock time | 20m 33s |
| Waiting for the human | 1m 47s |
| Active time | 18m 46s |
| - workers building | 4m 36s |
| - checks only (no worker running) | 10m 42s |
| - conductor alone | 3m 29s |
| Story checks (component) | 4m 19s in 5 runs, longest 1m 13s |
| Full-suite checks | 6m 47s in 7 runs, longest 1m 54s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-opus-5-5 | 192 | 42,951 | 0 | 154,836 | 12,114,919 |
| conductor | total | 192 | 42,951 | 0 | 154,836 | 12,114,919 |
| workers | claude-sonnet-5-5 | 112 | 44,027 | 250,166 | 0 | 2,324,143 |
| workers | total | 112 | 44,027 | 250,166 | 0 | 2,324,143 |
| all | claude-opus-5-5 | 192 | 42,951 | 0 | 154,836 | 12,114,919 |
| all | claude-sonnet-5-5 | 112 | 44,027 | 250,166 | 0 | 2,324,143 |
| all | total | 304 | 86,978 | 250,166 | 154,836 | 14,439,062 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| full-run-queue.lock-lib | claude-sonnet-5-5 | 32 | 17,972 | 76,061 | 0 | 603,988 |
| full-run-queue.lock-lib | total | 32 | 17,972 | 76,061 | 0 | 603,988 |
| full-run-queue.tier3-lock | claude-sonnet-5-5 | 24 | 12,589 | 58,931 | 0 | 617,894 |
| full-run-queue.tier3-lock | total | 24 | 12,589 | 58,931 | 0 | 617,894 |
| full-run-queue.conductor-text | claude-sonnet-5-5 | 14 | 4,171 | 37,291 | 0 | 273,333 |
| full-run-queue.conductor-text | total | 14 | 4,171 | 37,291 | 0 | 273,333 |
| full-run-queue.docs | claude-sonnet-5-5 | 12 | 4,192 | 37,962 | 0 | 227,763 |
| full-run-queue.docs | total | 12 | 4,192 | 37,962 | 0 | 227,763 |
| full-run-queue.retag | claude-sonnet-5-5 | 30 | 5,103 | 39,921 | 0 | 601,165 |
| full-run-queue.retag | total | 30 | 5,103 | 39,921 | 0 | 601,165 |
