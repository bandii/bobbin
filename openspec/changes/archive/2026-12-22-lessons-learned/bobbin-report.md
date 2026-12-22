Saved on 2026-12-22

# Bobbin run report: lessons-learned

## Stories

| Story | State | Attempts | Models | Escalated | Failed verifications | Flaky reruns | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| lessons-learned.own-config | done | 1 | sonnet | no | 0 | not recorded | 14s |
| lessons-learned.lessons-script | done | 1 | sonnet | no | 0 | not recorded | 1m 17s |
| lessons-learned.cleanup | done | 1 | sonnet | no | 0 | not recorded | 45s |
| lessons-learned.go-script | done | 1 | sonnet | no | 0 | not recorded | 33s |
| lessons-learned.conductor-text | done | 1 | sonnet | no | 0 | not recorded | 38s |
| lessons-learned.go-text | done | 1 | sonnet | no | 0 | not recorded | 29s |
| lessons-learned.planning-text | done | 1 | sonnet | no | 0 | not recorded | 16s |
| lessons-learned.setup-rule | done | 1 | sonnet | no | 0 | not recorded | 43s |
| lessons-learned.docs | done | 1 | sonnet | no | 0 | not recorded | 27s |

## Totals

| Number | Value |
| --- | --- |
| Done | 9 of 9 |
| First-attempt pass rate | 100% |
| Escalation rate | 0% |
| Fix stories | 0 |
| Red-epic episodes | 0 |
| Questions | 2 |
| Sessions | 1 |

## Time

| Part | Time |
| --- | --- |
| Wall-clock time | 20m 41s |
| Waiting for the human | 0s |
| Active time | 20m 41s |
| - workers building | 3m 40s |
| - checks only (no worker running) | 15m 0s |
| - conductor alone | 2m 1s |
| Story checks (component) | 8m 0s in 9 runs, longest 1m 37s |
| Full-suite checks | 9m 48s in 9 runs, longest 1m 41s |

The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.

## Tokens

| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| conductor | claude-opus-5-5 | 168 | 17,763 | 0 | 82,973 | 6,620,004 |
| conductor | total | 168 | 17,763 | 0 | 82,973 | 6,620,004 |
| workers | claude-sonnet-5-5 | 146 | 36,723 | 372,129 | 0 | 2,719,062 |
| workers | total | 146 | 36,723 | 372,129 | 0 | 2,719,062 |
| all | claude-opus-5-5 | 168 | 17,763 | 0 | 82,973 | 6,620,004 |
| all | claude-sonnet-5-5 | 146 | 36,723 | 372,129 | 0 | 2,719,062 |
| all | total | 314 | 54,486 | 372,129 | 82,973 | 9,339,066 |

## Tokens per story

| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |
| --- | --- | --- | --- | --- | --- | --- |
| lessons-learned.own-config | claude-sonnet-5-5 | 12 | 1,452 | 37,721 | 0 | 173,198 |
| lessons-learned.own-config | total | 12 | 1,452 | 37,721 | 0 | 173,198 |
| lessons-learned.lessons-script | claude-sonnet-5-5 | 26 | 9,730 | 66,442 | 0 | 605,048 |
| lessons-learned.lessons-script | total | 26 | 9,730 | 66,442 | 0 | 605,048 |
| lessons-learned.cleanup | claude-sonnet-5-5 | 18 | 4,227 | 38,198 | 0 | 345,739 |
| lessons-learned.cleanup | total | 18 | 4,227 | 38,198 | 0 | 345,739 |
| lessons-learned.go-script | claude-sonnet-5-5 | 20 | 3,284 | 36,496 | 0 | 377,240 |
| lessons-learned.go-script | total | 20 | 3,284 | 36,496 | 0 | 377,240 |
| lessons-learned.conductor-text | claude-sonnet-5-5 | 10 | 4,718 | 38,960 | 0 | 170,247 |
| lessons-learned.conductor-text | total | 10 | 4,718 | 38,960 | 0 | 170,247 |
| lessons-learned.go-text | claude-sonnet-5-5 | 14 | 2,565 | 27,770 | 0 | 223,662 |
| lessons-learned.go-text | total | 14 | 2,565 | 27,770 | 0 | 223,662 |
| lessons-learned.planning-text | claude-sonnet-5-5 | 10 | 1,592 | 38,348 | 0 | 135,708 |
| lessons-learned.planning-text | total | 10 | 1,592 | 38,348 | 0 | 135,708 |
| lessons-learned.setup-rule | claude-sonnet-5-5 | 22 | 5,256 | 41,954 | 0 | 453,801 |
| lessons-learned.setup-rule | total | 22 | 5,256 | 41,954 | 0 | 453,801 |
| lessons-learned.docs | claude-sonnet-5-5 | 14 | 3,899 | 46,240 | 0 | 234,419 |
| lessons-learned.docs | total | 14 | 3,899 | 46,240 | 0 | 234,419 |
