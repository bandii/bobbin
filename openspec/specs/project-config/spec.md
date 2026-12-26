# project-config Specification

## Purpose

Defines the single `bobbin.yaml` file that tells Bobbin's hooks and agents how a repository is organized into components, how each component is verified, and the limits for retries, models and parallel work.

## Requirements

### Requirement: One config file in the repo root
Bobbin SHALL read its configuration from `bobbin.yaml` in the repository root, as plain YAML, owned by the human. Agents SHALL NOT edit it; they propose changes in chat. The one exception is `bobbin-scan`, which SHALL write the file only after the human approves the proposal it showed.

#### Scenario: Config missing
- **WHEN** a Bobbin command needs the configuration and `bobbin.yaml` does not exist
- **THEN** the command stops and tells the user to run `/bobbin:setup`

#### Scenario: Config invalid YAML
- **WHEN** `bobbin.yaml` cannot be parsed
- **THEN** the command stops and reports the line and the parse problem

#### Scenario: Planning step proposes, does not edit
- **WHEN** the planning step finds a story path that no component owns
- **THEN** it proposes a component in chat and `bobbin.yaml` is unchanged

#### Scenario: Scan writes after approval
- **WHEN** the human approves the proposal that `bobbin-scan` showed
- **THEN** `bobbin-scan` writes `bobbin.yaml` with the approved content and nothing more

### Requirement: Components own paths
The config SHALL define components, each with `paths` globs, `tests` globs or `tests: none`, optional `depends_on` component names, optional `models`, and optional `notes`. Paths SHALL use `/` on every platform. A tracked file that matches no component's paths SHALL NOT fail validation. Only `/bobbin:setup` and `bobbin-scan` SHALL check all tracked files, and they SHALL report unowned files as a warning. A story cannot change an unowned file, because story paths must lie in a component.

#### Scenario: Unowned file
- **WHEN** setup or `bobbin-scan` validates the config and finds a tracked file that matches no component's paths
- **THEN** it warns, names the file, says that stories cannot change it, and the validation passes

#### Scenario: Unowned file during a run
- **WHEN** `assets/logo.png` is tracked, no component owns it, and `/bobbin:go` or `/bobbin:run` loads the config
- **THEN** the config is valid and no warning about the file is shown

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
Each component SHALL be able to define `story` steps and `component` steps, and the config SHALL define `full` steps for the epic branch. `story` steps SHALL accept the placeholders `{change}` (the change name), `{change_safe}` (the change name with every non-alphanumeric character replaced by `_`), `{id}` (the story ID) and `{id_safe}` (the story ID in the same safe form).

#### Scenario: Placeholder substitution
- **WHEN** a story step contains `{change}` and the story ID is `add-upload.parser`
- **THEN** the argument is run with `add-upload`, and `{change_safe}` becomes `add_upload`

#### Scenario: Story ID placeholders still work
- **WHEN** a story step contains `{id}` and the story ID is `add-upload.parser`
- **THEN** the argument is run with `add-upload.parser`, and `{id_safe}` becomes `add_upload_parser`

#### Scenario: Single-story change
- **WHEN** a story step contains `{change}` and the story ID is the change name `fix-login`
- **THEN** the argument is run with `fix-login`

#### Scenario: Unknown placeholder
- **WHEN** a step contains a placeholder other than `{change}`, `{change_safe}`, `{id}` or `{id_safe}`
- **THEN** validation fails and names the placeholder

### Requirement: Components selected by changed files
Bobbin SHALL select the steps to run from the files a story actually changed against the epic tip, never from the plan. Tier 1 SHALL use the components that own a changed file. Tier 2 SHALL use those components plus each component that directly depends on one of them; a component that depends on them only through another component SHALL be left to the full run. Both SHALL keep config order.

#### Scenario: Dependent component runs
- **WHEN** a story changes only files owned by `core` and `api` depends on `core`
- **THEN** tier 2 runs the `component` steps of both `core` and `api`

#### Scenario: Owning component only in tier 1
- **WHEN** a story changes only files owned by `core` and `api` depends on `core`
- **THEN** tier 1 runs the `story` steps of `core` only

#### Scenario: Indirect dependent not in tier 2
- **WHEN** a story changes only files owned by `core`, `api` depends on `core` and `web` depends on `api`
- **THEN** tier 2 runs the `component` steps of `core` and `api` only, and `web` is covered by the full run

### Requirement: Limits and models with defaults
The config SHALL accept `retries` (`worker` attempts, `escalator` attempts, `max_failed_verifications` per attempt), top-level `models` (`worker`, `escalator`, `fixer`; defaults `sonnet`, `opus`, `opus`) and `parallel` (`max_workers`). Missing values SHALL fall back to documented defaults. Any other key under `parallel` SHALL be reported as an unknown setting.

#### Scenario: Defaults apply
- **WHEN** `parallel` is absent
- **THEN** the ceiling is 3 workers

#### Scenario: Negative limit
- **WHEN** `max_workers` is zero or negative
- **THEN** validation fails

#### Scenario: Old full-run interval
- **WHEN** `parallel` still sets `full_every_merges`
- **THEN** validation warns that the setting is unknown and ignores it, because the full tier runs after every merge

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
`notes` and `test_tagging` SHALL each be either a text value or a pointer `{ file: <path> }`, at the top level and per component. Top-level `notes` SHALL also accept a map of roles (see "Notes per role"). They SHALL be given to agents as guidance and SHALL NOT be interpreted by hooks.

#### Scenario: Pointer to a missing file
- **WHEN** a `notes` pointer names a file that does not exist
- **THEN** validation fails and names the file

#### Scenario: Inline text
- **WHEN** `notes` is a block of text
- **THEN** the text is passed to workers unchanged

### Requirement: Every component declares its tests
Each component SHALL set `tests` to a non-empty list of globs, or to `none` for a component that has no tests of its own, such as documentation. Validation SHALL fail for a component that leaves `tests` out or gives an empty list, and the message SHALL offer both forms.

#### Scenario: Tests left out
- **WHEN** component `web` has `paths` and `story` steps but no `tests`
- **THEN** validation fails, names `web`, and says to add `tests` globs or `tests: none`

#### Scenario: Docs component
- **WHEN** component `docs` sets `tests: none`
- **THEN** validation passes, and stories in `docs` need no tagged test

#### Scenario: Empty list
- **WHEN** a component sets `tests: []`
- **THEN** validation fails the same way as when `tests` is left out

### Requirement: MCP allow-list
The config SHALL accept an optional top-level `mcp` list. Each entry SHALL be a server name, which allows every tool of that server, or `<server>/<tool>`, which allows one tool. The server name SHALL be written as it appears in Claude Code's tool names `mcp__<server>__<tool>`. The list SHALL apply to every worker. Without it, workers SHALL get no MCP tools.

#### Scenario: Server entry
- **WHEN** `bobbin.yaml` sets `mcp: [context7]`
- **THEN** every worker may call any `mcp__context7__*` tool

#### Scenario: Tool entry
- **WHEN** `bobbin.yaml` sets `mcp: [github/get_file_contents]`
- **THEN** a worker may call `mcp__github__get_file_contents` and no other `mcp__github__*` tool

#### Scenario: No mcp setting
- **WHEN** `bobbin.yaml` has no `mcp` list
- **THEN** every MCP call from a worker is blocked

#### Scenario: Per-component list
- **WHEN** a component sets `mcp`
- **THEN** validation warns that `mcp` is a top-level setting and the component's list is ignored

### Requirement: MCP entries are validated
Validation SHALL fail for an `mcp` value that is not a list of non-empty text entries, and for an entry with more than one `/`, an empty server or tool part, or characters outside letters, digits, `-`, `_` and `.`. An entry written as a full tool name (`mcp__...`) SHALL fail with a message giving the short form.

#### Scenario: Full tool name
- **WHEN** `bobbin.yaml` sets `mcp: [mcp__github__get_issue]`
- **THEN** validation fails and suggests `github/get_issue`

#### Scenario: Not a list
- **WHEN** `bobbin.yaml` sets `mcp: playwright`
- **THEN** validation fails and shows the list form

### Requirement: Skills lists
The config SHALL accept an optional top-level `skills` map with two optional lists: `worker` and `planning`. Each entry SHALL be a skill name as the `Skill` tool takes it: `<skill>`, or `<plugin>:<skill>` for a plugin skill. A `worker` list SHALL limit every worker to the listed skills. Without it, workers MAY call any skill except `bobbin:` skills. A `planning` list SHALL limit the planning step to the listed skills.

#### Scenario: Project skill for workers
- **WHEN** `bobbin.yaml` sets `skills: { worker: [db-migration] }`
- **THEN** every worker may call the skill `db-migration` and no other skill

#### Scenario: Plugin skill for workers
- **WHEN** `bobbin.yaml` sets `skills: { worker: [my-plugin:api-style] }`
- **THEN** every worker may call `my-plugin:api-style` and no other skill of `my-plugin`

#### Scenario: Planning skill
- **WHEN** `bobbin.yaml` sets `skills: { planning: [compound-engineering:ce-doc-review] }`
- **THEN** the planning step may call `compound-engineering:ce-doc-review`, and workers have no skill limit

#### Scenario: No skills setting
- **WHEN** `bobbin.yaml` has no `skills` map
- **THEN** a worker may call any skill except `bobbin:` skills

#### Scenario: Empty worker list
- **WHEN** `bobbin.yaml` sets `skills: { worker: [] }`
- **THEN** every skill call from a worker is blocked

#### Scenario: Per-component list
- **WHEN** a component sets `skills`
- **THEN** validation warns that `skills` is a top-level setting and the component's value is ignored

### Requirement: Skills map shape is validated
Validation SHALL fail for a `skills` value that is not a map, and for a key other than `worker` and `planning`. A plain list in place of the map SHALL fail with a message that shows the map form.

#### Scenario: Plain list
- **WHEN** `bobbin.yaml` sets `skills: [db-migration]`
- **THEN** validation fails and suggests `skills: { worker: [db-migration] }`

#### Scenario: Unknown key
- **WHEN** `bobbin.yaml` sets `skills: { conductor: [a] }`
- **THEN** validation fails and names the allowed keys `worker` and `planning`

### Requirement: Skill entries are validated
Validation SHALL fail for a list value that is not a list of non-empty text entries, and for an entry with characters outside letters, digits, `-`, `_`, `.`, `:` and `/`. An entry that starts with `/` SHALL fail with a message giving the name without the slash. An entry for a Bobbin skill (`bobbin:` followed by any name) SHALL fail in both lists, because Bobbin's own skills are never listed.

#### Scenario: Slash form
- **WHEN** `bobbin.yaml` sets `skills: { worker: [/db-migration] }`
- **THEN** validation fails and suggests `db-migration`

#### Scenario: Bobbin skill
- **WHEN** `bobbin.yaml` sets `skills: { planning: [bobbin:conductor] }`
- **THEN** validation fails and says that Bobbin skills cannot be listed

#### Scenario: List not a list
- **WHEN** `bobbin.yaml` sets `skills: { worker: db-migration }`
- **THEN** validation fails and shows the list form

### Requirement: Notes per role
Top-level `notes` SHALL accept a map with the optional roles `overall`, `worker` and `conductor`. Each role SHALL be text or a pointer `{ file: <path> }`. Text or a pointer directly under `notes` SHALL mean `overall`. The text MAY name skills and files, and Bobbin SHALL pass it on without parsing it.

#### Scenario: Three roles
- **WHEN** `notes` sets `overall` and `worker` to text and `conductor` to `{ file: docs/prompts/conductor.md }`, and the file exists
- **THEN** validation passes and each role keeps its own note

#### Scenario: Short form
- **WHEN** `bobbin.yaml` sets `notes: { file: docs/agents.md }`
- **THEN** the file is the `overall` note

#### Scenario: Missing prompt file
- **WHEN** `notes.conductor` points to a file that does not exist
- **THEN** validation fails and names `notes.conductor` and the file

### Requirement: Notes roles are validated
Validation SHALL fail for an unknown role, for `file` next to a role, for an empty map, and for roles in a component's `notes`. The message SHALL say which form is valid.

#### Scenario: Unknown role
- **WHEN** `bobbin.yaml` sets `notes: { planner: "x" }`
- **THEN** validation fails and names `overall`, `worker` and `conductor`

#### Scenario: Pointer mixed with a role
- **WHEN** `notes` holds both `file` and `worker`
- **THEN** validation fails and says to put `file` under a role

#### Scenario: Roles in a component
- **WHEN** component `core` sets `notes: { worker: "x" }`
- **THEN** validation fails, names `core`, and says that roles work only at the top level

### Requirement: Empty worker list is explicit
Validation SHALL fail when `skills` holds the key `worker` without a value. The message SHALL say to write `[]` for no skills, or to remove the key for no limit.

#### Scenario: All entries commented out
- **WHEN** `skills.worker` is present and every entry under it is a comment
- **THEN** validation fails, and the limit is not removed silently

### Requirement: Component fixer needs a top-level fixer
A component MAY set `models.fixer`. When a component sets it, `bobbin.yaml` SHALL also set the top-level `models.fixer`, because that fixer makes the final attempts. Validation SHALL fail when it is not set, and the default SHALL NOT count as set. When no component sets a fixer, the top-level default SHALL apply as before.

#### Scenario: Top-level fixer missing
- **WHEN** component `api` sets `models: { fixer: sonnet }` and the top-level `models` has no `fixer`
- **THEN** validation fails, names `api`, and says to set the top-level `models.fixer`

#### Scenario: Both fixers set
- **WHEN** component `api` sets `models: { fixer: sonnet }` and the top level sets `models: { fixer: opus }`
- **THEN** validation passes without a fixer warning

#### Scenario: No component fixer
- **WHEN** no component sets a fixer and `bobbin.yaml` has no top-level `models`
- **THEN** validation passes and the top-level fixer is `opus`

### Requirement: Same fixer twice
Validation SHALL warn when a component sets the same `fixer` as the top level. The warning SHALL name the component and the model. It SHALL say that the component's attempt is a duplicate and that the same model can repeat the same failed fix. The warning SHALL NOT fail validation or change the attempts.

#### Scenario: Same model on both levels
- **WHEN** component `api` and the top level both set `fixer: opus`
- **THEN** validation passes and warns that `api` runs `opus` one more time before the top-level fixer, which is also `opus`

#### Scenario: Fixer inherited
- **WHEN** component `web` sets no fixer and the top level sets `fixer: opus`
- **THEN** validation gives no fixer warning for `web`

### Requirement: OpenCode model map
OpenCode config validation SHALL accept an optional top-level `opencode` map with one optional key, `models`. The `models` map SHALL accept direct overrides for the `worker`, `escalator` and `fixer` roles. It SHALL also accept Claude model aliases as fallback mappings. Component `models` SHALL continue to select aliases.

#### Scenario: Role override is valid
- **WHEN** `models.worker` is `sonnet` and `opencode.models.worker` is `anthropic/claude-sonnet-5-5#high`
- **THEN** OpenCode validation passes, and the Claude worker role remains the alias `sonnet`

#### Scenario: Partial map is valid
- **WHEN** `models.worker` is `sonnet` and `opencode.models` contains only `sonnet: anthropic/claude-sonnet-5-5#high`
- **THEN** OpenCode validation passes, and the worker role remains the alias `sonnet`

#### Scenario: Unknown OpenCode setting
- **WHEN** the top-level `opencode` map contains a key other than `models`
- **THEN** validation fails and names that key

#### Scenario: Component host map
- **WHEN** a component sets its own `opencode` map
- **THEN** validation fails and says that OpenCode references are top-level only

### Requirement: OpenCode model references are validated
OpenCode validation SHALL allow each key of `opencode.models` to be `worker`, `escalator`, `fixer`, `haiku`, `sonnet`, `opus` or `fable`. Each value SHALL be a non-empty `provider/model` reference with an optional `#variant`, without whitespace or an empty provider, model or variant. Validation SHALL NOT require the model to be installed.

#### Scenario: Full role reference
- **WHEN** `opencode.models.worker` is `openai/gpt-6.1-sol#high`
- **THEN** validation passes and preserves the provider, model and variant

#### Scenario: Full reference
- **WHEN** `opencode.models.opus` is `openai/gpt-6.1-sol#high`
- **THEN** validation passes and preserves the provider, model and variant

#### Scenario: Unknown alias key
- **WHEN** `opencode.models` contains `gpt-4: openai/gpt-4`
- **THEN** validation fails and names the unknown key

#### Scenario: Malformed reference
- **WHEN** an override or mapping value lacks a provider or model, contains whitespace, or ends with an empty `#variant`
- **THEN** validation fails and shows the valid `provider/model#variant` form

#### Scenario: Model not currently installed
- **WHEN** an override or mapping has valid syntax but OpenCode does not offer that model
- **THEN** file validation still passes, and the OpenCode host reports availability during setup or before a run

### Requirement: Model map is host-specific
Claude Code SHALL ignore `opencode` blocks and SHALL NOT parse or validate their contents. A missing override or mapping SHALL NOT make a Claude configuration invalid. OpenCode SHALL require a role override or an alias mapping for each role it uses. A role override SHALL cover every use of that role.

#### Scenario: Claude uses the existing aliases
- **WHEN** a valid config has role aliases and no `opencode.models` entries
- **THEN** Claude validation and worker dispatch behave as before

#### Scenario: Claude ignores invalid OpenCode entries
- **WHEN** `bobbin.yaml` has an unknown OpenCode setting or a malformed OpenCode model reference
- **THEN** Claude validation and dispatch behave as before, and OpenCode validation reports the problem

#### Scenario: Role override needs no alias mapping
- **WHEN** `opencode.models.worker` has a valid reference and no worker alias has a mapping
- **THEN** OpenCode accepts the worker role without requiring an alias mapping

#### Scenario: Unused alias is unmapped
- **WHEN** a config maps only its effective worker, escalator and fixer aliases
- **THEN** OpenCode accepts the config without requiring role overrides or references for unused aliases

#### Scenario: Mixed overrides and fallbacks
- **WHEN** a config overrides only `worker` and maps the aliases used by `escalator` and `fixer`
- **THEN** OpenCode accepts the config without mappings for aliases used only by `worker`

### Requirement: Compaction switch
The config SHALL accept the top-level setting `compact`, `true` or `false`, with the default `true`. With `false`, Bobbin SHALL NOT ask the host for a compaction, and the pause line SHALL NOT say that it is safe to compact. The setting SHALL NOT change compactions that the user or the host starts. Any other value SHALL fail validation.

#### Scenario: Default
- **WHEN** `bobbin.yaml` does not contain `compact`
- **THEN** Bobbin compacts at the pause points

#### Scenario: Switched off
- **WHEN** `bobbin.yaml` contains `compact: false` and `/bobbin:go add-upload` reaches a pause point
- **THEN** the last line is only the command to continue with, and the session is not compacted

#### Scenario: Wrong value
- **WHEN** `bobbin.yaml` contains `compact: sometimes`
- **THEN** validation fails and names the setting and its allowed values
