# Spec Delta

## MODIFIED Requirements

### Requirement: Run totals
For the change the report SHALL show: stories done out of total, first-attempt pass rate, escalation rate, fix stories and red-epic episodes, questions asked of the human, total tokens per model, number of sessions and total wall-clock time. Next to the wall-clock time it SHALL show the time spent waiting for the human and the active time.

#### Scenario: Totals
- **WHEN** a change has six stories, five passed on the first attempt and one was escalated
- **THEN** the totals show 6/6 done, a first-attempt pass rate of 83% and an escalation rate of 17%

#### Scenario: Total tokens per model
- **WHEN** the conductor used 1,000 input tokens of `claude-opus-5-6` and the workers used 2,000 input tokens of the same model
- **THEN** the report shows both numbers and a total of 3,000 input tokens for `claude-opus-5-6`

#### Scenario: New model version
- **WHEN** a transcript used a model version that came out after the plugin
- **THEN** the report shows its tokens under its model ID, like those of any other model

## REMOVED Requirements

### Requirement: Estimated cost
**Reason**: The prices went out of date with each model release, and nothing except the report used them.
**Migration**: Use the tokens per model in the report. To get a cost, multiply them by the current prices on https://platform.claude.com/docs/en/about-claude/pricing.
