Saved on 2026-12-22

# Bobbin run report: epic-test-tags

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| epic-test-tags.guard | done | 1 | sonnet | no | 0 | 0 | 9m 8s |
| epic-test-tags.brief-scan | done | 1 | sonnet | no | 0 | 0 | 1m 18s |
| epic-test-tags.docs | done | 1 | sonnet | no | 0 | not recorded | 44s |
| epic-test-tags.retag | done | 1 | sonnet | no | 0 | 0 | 13m 34s |

## Totals

| Number | Value |
| --- | --- |
| Done | 4 of 4 |
| First-attempt pass rate | 100% |
| Escalation rate | 0% |
| Fix stories | 0 |
| Red-epic episodes | 0 |
| Questions | 2 |
| Sessions | 1 |

## Time

| Part | Time |
| --- | --- |
| Wall-clock time | 39m 37s |
| Waiting for the human | 3m 7s |
| Active time | 36m 30s |
| - workers building | 24m 0s |
| - checks only (no worker running) | 8m 11s |
| - conductor alone | 4m 20s |
| Story checks (component) | 4m 11s in 4 runs, longest 1m 43s |
| Full-suite checks | 5m 26s in 4 runs, longest 1m 34s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-opus-5-5 | 120 | 17,416 | 0 | 94,778 | 4,164,471 |
| conductor | total | 120 | 17,416 | 0 | 94,778 | 4,164,471 |
| workers | claude-sonnet-5-5 | 206 | 55,214 | 310,464 | 0 | 7,086,330 |
| workers | total | 206 | 55,214 | 310,464 | 0 | 7,086,330 |
| all | claude-opus-5-5 | 120 | 17,416 | 0 | 94,778 | 4,164,471 |
| all | claude-sonnet-5-5 | 206 | 55,214 | 310,464 | 0 | 7,086,330 |
| all | total | 326 | 72,630 | 310,464 | 94,778 | 11,250,801 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| epic-test-tags.guard | claude-sonnet-5-5 | 84 | 29,247 | 137,635 | 0 | 4,152,229 |
| epic-test-tags.guard | total | 84 | 29,247 | 137,635 | 0 | 4,152,229 |
| epic-test-tags.brief-scan | claude-sonnet-5-5 | 30 | 9,343 | 64,141 | 0 | 883,603 |
| epic-test-tags.brief-scan | total | 30 | 9,343 | 64,141 | 0 | 883,603 |
| epic-test-tags.docs | claude-sonnet-5-5 | 12 | 7,257 | 61,216 | 0 | 231,513 |
| epic-test-tags.docs | total | 12 | 7,257 | 61,216 | 0 | 231,513 |
| epic-test-tags.retag | claude-sonnet-5-5 | 80 | 9,367 | 47,472 | 0 | 1,818,985 |
| epic-test-tags.retag | total | 80 | 9,367 | 47,472 | 0 | 1,818,985 |
