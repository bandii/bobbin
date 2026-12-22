## MODIFIED Requirements

### Requirement: Propose verification steps and story filters
For each component `bobbin-scan` SHALL propose `story`, `component` and `full` steps for its detected test framework, using a documented filter per framework that selects the tests of one change by its change tag (for example a trait filter for .NET, a name pattern for Vitest and Jest, a marker for pytest, a subtest pattern for Go), and a matching `test_tagging` note. Before it runs a proposed step on a sample, it SHALL tell the human that it runs the repository's real test command.

#### Scenario: Filter checked on a sample
- **WHEN** a story filter is proposed
- **THEN** the skill runs it with a sample change name and reports whether it selects zero tests and whether the runner exits with success when nothing matches

#### Scenario: Silent success on zero matches
- **WHEN** the runner exits with success for a filter that matches nothing
- **THEN** the skill warns that the verify gate relies on its own check of the story's test files

#### Scenario: Sample run announced
- **WHEN** the skill is about to check a story filter on a sample
- **THEN** it names the command it will run before it runs it

#### Scenario: npm on Windows
- **WHEN** a proposed step starts `npm`
- **THEN** the step also has a `windows` key that starts `npm.cmd` with the same arguments

#### Scenario: Filter uses the change tag
- **WHEN** the scan proposes a story step for a Vitest component
- **THEN** the step filters with `-t` and the pattern `@{change}( |$)`, and the `test_tagging` note asks for `@<change>` followed by a space in the test name

## ADDED Requirements

### Requirement: Story filters match one change only
A story filter proposed by `bobbin-scan` SHALL NOT select tests of a change whose name starts with the change name.

#### Scenario: Longer change name
- **WHEN** the proposed Vitest filter runs for change `add-upload` in a repo with tests tagged `@add-upload` and `@add-upload-v2`
- **THEN** it selects only the tests tagged `@add-upload`
