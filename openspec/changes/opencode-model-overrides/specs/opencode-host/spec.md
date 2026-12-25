# Spec Delta

## MODIFIED Requirements

### Requirement: OpenCode model resolution
For each attempt, OpenCode SHALL use the direct reference of its `worker`, `escalator` or `fixer` role when one exists. Otherwise it SHALL resolve the attempt's effective Claude alias through `opencode.models`. It SHALL pass the provider, model and optional variant to the worker. Shared alias strength rules SHALL remain unchanged.

#### Scenario: Role override wins
- **WHEN** a story uses the worker role and `opencode.models.worker` is `anthropic/claude-sonnet-5-5#high`
- **THEN** its OpenCode worker starts with that reference, even when the worker alias has a different mapping

#### Scenario: Alias mapped to a full reference
- **WHEN** a story has no worker role override, uses worker alias `sonnet`, and `opencode.models.sonnet` is `anthropic/claude-sonnet-5-5#high`
- **THEN** its OpenCode worker starts with provider `anthropic`, model `claude-sonnet-5-5` and variant `high`

#### Scenario: Component override
- **WHEN** two components select different aliases for a story and no direct override covers the role
- **THEN** OpenCode resolves the stronger alias under the existing model rules, not the lexicographic order of full model references

#### Scenario: Component aliases with a role override
- **WHEN** components select different worker aliases and `opencode.models.worker` has a direct reference
- **THEN** every OpenCode worker attempt for that role uses the direct reference without mappings for those aliases

#### Scenario: Mapping missing or unavailable
- **WHEN** a role has neither an override nor an effective alias mapping, or its selected model is unavailable in OpenCode
- **THEN** setup or the run names the role or alias and reference and stops before creating a branch, worktree or worker

### Requirement: OpenCode session reports
`/bobbin:report` SHALL read OpenCode sessions through the host API and use the shared report calculation. It SHALL identify conductor sessions by their Bobbin commands and workers by parent session, worker agent and `STORY` lines. It SHALL show full model references and SHALL recognize escalation through role overrides or alias mappings. It SHALL NOT read Claude transcripts or OpenCode's database.

#### Scenario: Attempts and models found
- **WHEN** a change has two worker attempts in OpenCode
- **THEN** the report links both child sessions to their story and shows the full model reference used by each attempt

#### Scenario: Escalation with role overrides
- **WHEN** one attempt uses the configured worker reference and a later attempt uses the configured escalator reference
- **THEN** the report marks the story as escalated without requiring Claude aliases in either reference

#### Scenario: Missing historical sessions
- **WHEN** OpenCode no longer returns a run's sessions
- **THEN** the report marks session-derived numbers missing and still shows state from `tasks.md` and git

#### Scenario: Saved report
- **WHEN** a user runs `/bobbin:report <change> --save` in OpenCode
- **THEN** the report is written to the same change file as in Claude Code

#### Scenario: Report before the archive
- **WHEN** `/bobbin:go <change>` reaches the archive step and the user agrees to save the report
- **THEN** the model gets and saves the report through a Bobbin tool, and the archive follows in the same session
