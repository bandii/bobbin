# Spec Delta

## ADDED Requirements

### Requirement: Context per step
The report SHALL show, for the conductor and for the workers, the number of model calls, the smallest context of a call and the average context of a call. The context of a call SHALL be its input tokens plus its cache writes plus its cache reads. A response stored as several transcript lines SHALL count as one call.

#### Scenario: Conductor context
- **WHEN** the conductor session has three calls with contexts of 80,000, 85,000 and 90,000 tokens
- **THEN** the report shows 3 calls, a smallest context of 80,000 and an average context of 85,000 for the conductor

#### Scenario: No transcripts
- **WHEN** no conductor session of the change is found
- **THEN** the section shows the numbers as missing and shows no tip

### Requirement: Tip for a large context
When the smallest conductor context is above 50,000 tokens, the report SHALL add a tip under the section. The tip SHALL name that size and tell the user to turn off plugins and MCP servers the run does not need, with `/plugin` and `/mcp`, before the next run. Bobbin SHALL NOT change any setting for this.

#### Scenario: Large context
- **WHEN** the smallest conductor context is 82,000 tokens
- **THEN** the report shows a tip that each conductor step re-reads at least 82,000 tokens and names `/plugin` and `/mcp`

#### Scenario: Small context
- **WHEN** the smallest conductor context is 30,000 tokens
- **THEN** the report shows the section and no tip

#### Scenario: Tip in the saved report
- **WHEN** the user runs `/bobbin:report add-upload --save` and the smallest conductor context is 82,000 tokens
- **THEN** `openspec/changes/add-upload/bobbin-report.md` holds the section and the tip
