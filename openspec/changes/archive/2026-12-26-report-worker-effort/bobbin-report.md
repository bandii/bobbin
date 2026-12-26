Saved on 2026-12-26

# Bobbin run report: report-worker-effort

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| report-worker-effort.totals | done | 1 | sonnet | no | 0 | 0 | 3m 31s |
| report-worker-effort.context-use | done | 1 | sonnet | no | 1 | 0 | 4m 15s |
| report-worker-effort.claude-data | done | 1 | sonnet | no | 0 | 0 | 3m 40s |
| report-worker-effort.claude-report | done | 1 | sonnet | no | 0 | 0 | 2m 52s |
| report-worker-effort.opencode | done | 2 | sonnet, sonnet | no | 0 | 0 | 6m 46s |
| report-worker-effort.docs | done | 1 | sonnet | no | 0 | not recorded | 1m 26s |

## Totals

| Number | Value |
| --- | --- |
| Done | 6 of 6 |
| First-attempt pass rate | 83% |
| Escalation rate | 0% |
| Fix stories | 0 |
| Red-epic episodes | 0 |
| Questions | 6 |
| Sessions | 2 |

## Time

| Part | Time |
| --- | --- |
| Wall-clock time | 1h 32m 7s |
| Waiting for the human | 40m 26s |
| Active time | 51m 42s |
| - workers building | 18m 29s |
| - checks only (no worker running) | 29m 59s |
| - conductor alone | 3m 13s |
| Story checks (component) | 10m 31s in 5 runs, longest 3m 15s |
| Full-suite checks | 12m 50s in 6 runs, longest 3m 49s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-sonnet-5-6 | 156 | 30,855 | 0 | 164,946 | 5,581,995 |
| conductor | total | 156 | 30,855 | 0 | 164,946 | 5,581,995 |
| workers | claude-sonnet-5-6 | 160 | 98,833 | 638,979 | 0 | 5,125,722 |
| workers | total | 160 | 98,833 | 638,979 | 0 | 5,125,722 |
| all | claude-sonnet-5-6 | 316 | 129,688 | 638,979 | 164,946 | 10,707,717 |
| all | total | 316 | 129,688 | 638,979 | 164,946 | 10,707,717 |

## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 75 | 38,121 | 76,628 |
| workers | 74 | 27,119 | 77,904 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| report-worker-effort.totals | claude-sonnet-5-6 | 14 | 4,296 | 46,599 | 0 | 269,982 |
| report-worker-effort.totals | total | 14 | 4,296 | 46,599 | 0 | 269,982 |
| report-worker-effort.context-use | claude-sonnet-5-6 | 34 | 18,477 | 76,907 | 0 | 899,775 |
| report-worker-effort.context-use | total | 34 | 18,477 | 76,907 | 0 | 899,775 |
| report-worker-effort.claude-data | claude-sonnet-5-6 | 16 | 17,280 | 114,694 | 0 | 627,834 |
| report-worker-effort.claude-data | total | 16 | 17,280 | 114,694 | 0 | 627,834 |
| report-worker-effort.claude-report | claude-sonnet-5-6 | 20 | 11,045 | 85,632 | 0 | 563,086 |
| report-worker-effort.claude-report | total | 20 | 11,045 | 85,632 | 0 | 563,086 |
| report-worker-effort.opencode | claude-sonnet-5-6 | 46 | 36,642 | 225,168 | 0 | 1,770,179 |
| report-worker-effort.opencode | total | 46 | 36,642 | 225,168 | 0 | 1,770,179 |
| report-worker-effort.docs | claude-sonnet-5-6 | 30 | 11,093 | 89,979 | 0 | 994,866 |
| report-worker-effort.docs | total | 30 | 11,093 | 89,979 | 0 | 994,866 |

## Missing data

- Sessions whose subagents folder is missing: 4522317b-ab78-4600-814c-0303593339ac.

Claude Code deletes transcripts after `cleanupPeriodDays` (30 days by default). State, done count and the fix-story floor still come from `tasks.md` and git.
