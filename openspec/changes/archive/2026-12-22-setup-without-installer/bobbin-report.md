Saved on 2026-12-22

# Bobbin run report: setup-without-installer

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| setup-without-installer.setup-installs | done | 1 | sonnet | no | 0 | not recorded | 59s |
| setup-without-installer.go-hint | done | 1 | sonnet | no | 0 | not recorded | 14s |
| setup-without-installer.license | done | 1 | sonnet | no | 0 | not recorded | 20s |

## Totals

| Number | Value |
| --- | --- |
| Done | 3 of 3 |
| First-attempt pass rate | 100% |
| Escalation rate | 0% |
| Fix stories | 0 |
| Red-epic episodes | 0 |
| Questions | 3 |
| Sessions | 1 |

## Time

| Part | Time |
| --- | --- |
| Wall-clock time | 8m 23s |
| Waiting for the human | 0s |
| Active time | 8m 23s |
| - workers building | 59s |
| - checks only (no worker running) | 6m 12s |
| - conductor alone | 1m 11s |
| Story checks (component) | 3m 23s in 3 runs, longest 1m 9s |
| Full-suite checks | 3m 29s in 3 runs, longest 1m 12s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-opus-5-5 | 90 | 10,985 | 0 | 210,828 | 2,771,315 |
| conductor | total | 90 | 10,985 | 0 | 210,828 | 2,771,315 |
| workers | claude-sonnet-5-5 | 42 | 11,600 | 135,263 | 0 | 749,415 |
| workers | total | 42 | 11,600 | 135,263 | 0 | 749,415 |
| all | claude-opus-5-5 | 90 | 10,985 | 0 | 210,828 | 2,771,315 |
| all | claude-sonnet-5-5 | 42 | 11,600 | 135,263 | 0 | 749,415 |
| all | total | 132 | 22,585 | 135,263 | 210,828 | 3,520,730 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| setup-without-installer.setup-installs | claude-sonnet-5-5 | 22 | 7,750 | 58,684 | 0 | 472,177 |
| setup-without-installer.setup-installs | total | 22 | 7,750 | 58,684 | 0 | 472,177 |
| setup-without-installer.go-hint | claude-sonnet-5-5 | 10 | 1,353 | 38,190 | 0 | 140,078 |
| setup-without-installer.go-hint | total | 10 | 1,353 | 38,190 | 0 | 140,078 |
| setup-without-installer.license | claude-sonnet-5-5 | 10 | 2,497 | 38,389 | 0 | 137,160 |
| setup-without-installer.license | total | 10 | 2,497 | 38,389 | 0 | 137,160 |
