# project-config Specification

## Purpose

Defines the single `bobbin.yaml` file that tells Bobbin's hooks and agents how a repository is organized into components, how each component is verified, and the limits for retries, models and parallel work.

## Requirements

### Requirement: One config file in the repo root
Bobbin SHALL read its configuration from `bobbin.yaml` in the repository root, as plain YAML, owned by the human. Agents SHALL NOT edit it; they propose changes in chat.

#### Scenario: Config missing
- **WHEN** a Bobbin command needs the configuration and `bobbin.yaml` does not exist
- **THEN** the command stops and tells the user to run `/bobbin:setup`

#### Scenario: Config invalid YAML
- **WHEN** `bobbin.yaml` cannot be parsed
- **THEN** the command stops and reports the line and the parse problem

### Requirement: Components own paths
The config SHALL define components, each with `paths` globs, optional `tests` globs, optional `depends_on` component names, optional `models`, and optional `notes`. Every tracked file SHALL belong to at least one component. Paths SHALL use `/` on every platform.

#### Scenario: Unowned file
- **WHEN** validation finds a tracked file that matches no component's paths
- **THEN** it reports the file and the validation fails

#### Scenario: Unknown dependency
- **WHEN** a component lists a `depends_on` name that is not a component
- **THEN** validation fails and names the component and the unknown name

#### Scenario: Dependency cycle
- **WHEN** `depends_on` edges form a cycle
- **THEN** validation fails and lists the components in the cycle

### Requirement: Verification steps are argument arrays
Each verification step SHALL have a `name`, a `cmd` that is an array of arguments run without a shell, an optional `windows` or `macos` override array, and an optional `timeout_minutes` that defaults to 10. Secrets SHALL NOT be stored in the file.

#### Scenario: Shell string rejected
- **WHEN** a step's `cmd` is a single string instead of an array
- **THEN** validation fails and says the command must be an argument array

#### Scenario: Platform override
- **WHEN** a step has a `windows` array and runs on Windows
- **THEN** the `windows` array is used instead of `cmd`

#### Scenario: Step over its timeout
- **WHEN** a step runs longer than its `timeout_minutes`
- **THEN** it is stopped and counts as failed

### Requirement: Three verification tiers
Each component SHALL be able to define `story` steps and `component` steps, and the config SHALL define `full` steps for the epic branch. `story` steps SHALL accept the placeholders `{id}` (the story ID) and `{id_safe}` (the ID with every non-alphanumeric character replaced by `_`).

#### Scenario: Placeholder substitution
- **WHEN** a story step contains `{id}` and the story ID is `add-upload.parser`
- **THEN** the argument is run with `add-upload.parser`, and `{id_safe}` becomes `add_upload_parser`

#### Scenario: Unknown placeholder
- **WHEN** a step contains a placeholder other than `{id}` or `{id_safe}`
- **THEN** validation fails and names the placeholder

### Requirement: Components selected by changed files
Bobbin SHALL select the steps to run from the files a story actually changed, by `git diff` against the epic tip: the steps of each component that owns a changed file, plus the steps of each component that depends on one of them, in config order.

#### Scenario: Dependent component runs
- **WHEN** a story changes only files owned by `core` and `api` depends on `core`
- **THEN** the `component` steps of both `core` and `api` run

### Requirement: Limits and models with defaults
The config SHALL accept `retries` (`worker` attempts, `escalator` attempts, `max_failed_verifications` per attempt), top-level `models` (`worker`, `escalator`, `fixer`; defaults `sonnet`, `opus`, `opus`) and `parallel` (`max_workers`, `full_every_merges`). Missing values SHALL fall back to documented defaults.

#### Scenario: Defaults apply
- **WHEN** `parallel` is absent
- **THEN** the ceiling is 3 workers and a full run happens after every 5 merges

#### Scenario: Negative limit
- **WHEN** `max_workers` is zero or negative
- **THEN** validation fails

### Requirement: Component-level models
A component SHALL be able to override any of the top-level `models` (`worker`, `escalator`, `fixer`) with its own `models` map, so complex and simple parts of a monorepo can use different models. Values not set on the component SHALL fall back to the top-level `models`. Model values SHALL be Claude Code model aliases from a list shipped with the plugin, ordered from weakest to strongest; validation SHALL fail on an unknown alias.

#### Scenario: Complex component
- **WHEN** the top level has `worker: sonnet` and component `core` has `models: { worker: opus }`
- **THEN** stories in `core` start with `opus` and stories in other components with `sonnet`

#### Scenario: Partial override
- **WHEN** component `docs` sets only `models: { worker: haiku }`
- **THEN** its stories start with `haiku` and escalate to the top-level escalator model

#### Scenario: Unknown alias
- **WHEN** a component sets `models: { worker: gpt-4 }`
- **THEN** validation fails and names the component and the value

#### Scenario: Escalator not stronger
- **WHEN** a component's effective escalator model is not stronger than its worker model
- **THEN** validation warns that escalation for that component only retries with the same or a weaker model

### Requirement: Notes as text or pointer
`notes` and `test_tagging` SHALL each be either a text value or a pointer `{ file: <path> }`, at the top level and per component. They SHALL be given to agents as guidance and SHALL NOT be interpreted by hooks.

#### Scenario: Pointer to a missing file
- **WHEN** a `notes` pointer names a file that does not exist
- **THEN** validation fails and names the file

#### Scenario: Inline text
- **WHEN** `notes` is a block of text
- **THEN** the text is passed to workers unchanged
