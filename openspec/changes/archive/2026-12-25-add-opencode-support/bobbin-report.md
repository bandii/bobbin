Saved on 2026-12-25

# Bobbin run report: add-opencode-support

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| add-opencode-support.model-config | done | 1 | sonnet | no | 0 | 0 | 2m 12s |
| add-opencode-support.export-package | done | 1 | sonnet | no | 0 | not recorded | 3m 42s |
| add-opencode-support.export-copy | done | 1 | sonnet | no | 0 | not recorded | 1m 9s |
| add-opencode-support.opencode-prompts | done | 1 | sonnet | no | 0 | not recorded | 3m 5s |
| add-opencode-support.native-inventory | done | 1 | sonnet | no | 0 | not recorded | 2m 59s |
| add-opencode-support.model-preflight | done | 1 | sonnet | no | 0 | not recorded | 3m 50s |
| add-opencode-support.worker-permissions | done | 1 | sonnet | no | 0 | not recorded | 3m 40s |
| add-opencode-support.idle-verification | done | 1 | sonnet | no | 0 | not recorded | 3m 38s |
| add-opencode-support.archive-prompts | done | 1 | sonnet | no | 0 | not recorded | 9m 46s |
| add-opencode-support.shared-report-fields | done | 1 | sonnet | no | 0 | not recorded | 1m 3s |
| add-opencode-support.opencode-reports | done | 1 | sonnet | no | 0 | not recorded | 7m 25s |
| add-opencode-support.setup-host-option | done | 1 | sonnet | no | 0 | not recorded | 58s |
| add-opencode-support.opencode-setup | done | 1 | sonnet | no | 0 | not recorded | 3h 40m 57s |
| add-opencode-support.installer-hosts | done | 1 | sonnet | no | 0 | not recorded | 4m 46s |

## Totals

| Number | Value |
| --- | --- |
| Done | 14 of 14 |
| First-attempt pass rate | 100% |
| Escalation rate | 0% |
| Fix stories | 0 |
| Red-epic episodes | 0 |
| Questions | 3 |
| Sessions | 1 |

## Time

| Part | Time |
| --- | --- |
| Wall-clock time | 5h 11m 12s |
| Waiting for the human | 11m 9s |
| Active time | 5h 0m 3s |
| - workers building | 4h 23m 53s |
| - checks only (no worker running) | 31m 9s |
| - conductor alone | 5m 1s |
| Story checks (component) | 1m 28s in 1 run, longest 1m 28s |
| Full-suite checks | 58s in 1 run, longest 58s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-opus-5-6 | 178 | 48,209 | 0 | 333,011 | 10,250,347 |
| conductor | total | 178 | 48,209 | 0 | 333,011 | 10,250,347 |
| workers | claude-sonnet-5-6 | 460 | 368,601 | 1,816,306 | 0 | 22,994,804 |
| workers | total | 460 | 368,601 | 1,816,306 | 0 | 22,994,804 |
| all | claude-opus-5-6 | 178 | 48,209 | 0 | 333,011 | 10,250,347 |
| all | claude-sonnet-5-6 | 460 | 368,601 | 1,816,306 | 0 | 22,994,804 |
| all | total | 638 | 416,810 | 1,816,306 | 333,011 | 33,245,151 |

## Context per step

| Source | Calls | Smallest context | Average context |
| --- | --- | --- | --- |
| conductor | 87 | 36,560 | 121,650 |
| workers | 229 | 25,891 | 108,347 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| add-opencode-support.model-config | claude-sonnet-5-6 | 16 | 9,218 | 85,072 | 0 | 462,713 |
| add-opencode-support.model-config | total | 16 | 9,218 | 85,072 | 0 | 462,713 |
| add-opencode-support.export-package | claude-sonnet-5-6 | 34 | 18,863 | 126,946 | 0 | 1,410,231 |
| add-opencode-support.export-package | total | 34 | 18,863 | 126,946 | 0 | 1,410,231 |
| add-opencode-support.export-copy | claude-sonnet-5-6 | 14 | 9,751 | 51,188 | 0 | 277,895 |
| add-opencode-support.export-copy | total | 14 | 9,751 | 51,188 | 0 | 277,895 |
| add-opencode-support.opencode-prompts | claude-sonnet-5-6 | 16 | 33,821 | 122,350 | 0 | 565,632 |
| add-opencode-support.opencode-prompts | total | 16 | 33,821 | 122,350 | 0 | 565,632 |
| add-opencode-support.native-inventory | claude-sonnet-5-6 | 42 | 21,772 | 124,826 | 0 | 1,731,259 |
| add-opencode-support.native-inventory | total | 42 | 21,772 | 124,826 | 0 | 1,731,259 |
| add-opencode-support.model-preflight | claude-sonnet-5-6 | 40 | 33,999 | 184,922 | 0 | 2,332,156 |
| add-opencode-support.model-preflight | total | 40 | 33,999 | 184,922 | 0 | 2,332,156 |
| add-opencode-support.worker-permissions | claude-sonnet-5-6 | 40 | 30,554 | 155,536 | 0 | 2,098,629 |
| add-opencode-support.worker-permissions | total | 40 | 30,554 | 155,536 | 0 | 2,098,629 |
| add-opencode-support.idle-verification | claude-sonnet-5-6 | 42 | 32,092 | 149,722 | 0 | 2,157,128 |
| add-opencode-support.idle-verification | total | 42 | 32,092 | 149,722 | 0 | 2,157,128 |
| add-opencode-support.archive-prompts | claude-sonnet-5-6 | 46 | 25,601 | 134,493 | 0 | 1,999,460 |
| add-opencode-support.archive-prompts | total | 46 | 25,601 | 134,493 | 0 | 1,999,460 |
| add-opencode-support.shared-report-fields | claude-sonnet-5-6 | 12 | 9,515 | 71,579 | 0 | 308,716 |
| add-opencode-support.shared-report-fields | total | 12 | 9,515 | 71,579 | 0 | 308,716 |
| add-opencode-support.opencode-reports | claude-sonnet-5-6 | 94 | 67,224 | 260,782 | 0 | 7,132,905 |
| add-opencode-support.opencode-reports | total | 94 | 67,224 | 260,782 | 0 | 7,132,905 |
| add-opencode-support.setup-host-option | claude-sonnet-5-6 | 18 | 7,079 | 54,720 | 0 | 409,260 |
| add-opencode-support.setup-host-option | total | 18 | 7,079 | 54,720 | 0 | 409,260 |
| add-opencode-support.opencode-setup | claude-sonnet-5-6 | 20 | 36,725 | 163,335 | 0 | 958,708 |
| add-opencode-support.opencode-setup | total | 20 | 36,725 | 163,335 | 0 | 958,708 |
| add-opencode-support.installer-hosts | claude-sonnet-5-6 | 26 | 32,387 | 130,835 | 0 | 1,150,112 |
| add-opencode-support.installer-hosts | total | 26 | 32,387 | 130,835 | 0 | 1,150,112 |
