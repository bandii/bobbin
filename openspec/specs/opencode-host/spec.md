# opencode-host Specification

## Purpose

Runs Bobbin inside OpenCode V2 with the same plans, verification rules and git state as Claude Code. Defines the host-specific behavior without creating a second orchestration implementation.

## Requirements

### Requirement: Claude Code remains the baseline
The Claude Code plugin SHALL be the baseline for the OpenCode package. Adding OpenCode support SHALL NOT change the existing Claude Code commands, hooks, configuration values or run behavior. Both hosts SHALL use the same change files, `bobbin.yaml`, branches and `.bobbin/` folder.

#### Scenario: Existing Claude installation
- **WHEN** a user installs or loads the updated plugin in Claude Code
- **THEN** the existing Claude commands, worker, hooks and reports work without an npm install or a configuration migration

#### Scenario: Resume on the other host
- **WHEN** a user starts a run in Claude Code and resumes it in OpenCode, or the reverse
- **THEN** the second host reads story state from `tasks.md` and git, and session-local attempt counts start again

### Requirement: Native OpenCode inventory
The OpenCode package SHALL register `/bobbin:setup`, `/bobbin:go`, `/bobbin:run` and `/bobbin:report`, the skills `bobbin:conductor`, `bobbin:planning` and `bobbin:bobbin-scan`, and the agent `bobbin:bobbin-worker` in OpenCode V2. It SHALL NOT register a Bobbin primary agent or change OpenCode's default agent.

#### Scenario: Local plugin load
- **WHEN** a developer prepares `export/opencode/` with the shared copy and its dependencies, and loads that folder in OpenCode V2
- **THEN** every command, skill and the worker agent is available under its listed name

#### Scenario: Session starts
- **WHEN** a user starts an OpenCode session with Bobbin enabled
- **THEN** the session keeps its selected primary agent and model until the user or a Bobbin command changes them

#### Scenario: Command sent as text
- **WHEN** a Bobbin command reaches the session as plain text, as with `opencode run "/bobbin:run <change>"`
- **THEN** the session gets the prompt of that command with its arguments

### Requirement: Shared orchestration behavior
OpenCode runs SHALL preserve the story format, worktree layout, dispatch rules, verification tiers, serialized landing, retries, fix stories, lessons and human decisions defined by the existing capabilities. The OpenCode package SHALL take these rules from the shared code and SHALL act only as a host adapter. It SHALL NOT become a separate runner or state store.

#### Scenario: Planned change runs in OpenCode
- **WHEN** a user runs `/bobbin:run <change>` in OpenCode with valid stories and configuration
- **THEN** Bobbin applies the same dispatch, verification, landing and retry rules as a Claude Code run

#### Scenario: Run finishes
- **WHEN** every story is done and the final full verification passes in OpenCode
- **THEN** the epic branch is reported ready for human review, and no epic merge or push occurs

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

### Requirement: Background worker dispatch
The conductor SHALL start each OpenCode worker as a background child session with the selected agent and resolved model. It SHALL keep the worker's story brief, worktree isolation and result contract, and SHALL NOT wait for workers in the foreground.

#### Scenario: Independent stories
- **WHEN** two independent stories are ready and the worker limit allows both
- **THEN** two `bobbin:bobbin-worker` child sessions run concurrently in their own story worktrees

#### Scenario: Worker result
- **WHEN** an OpenCode worker finishes without a valid result block
- **THEN** the conductor treats that attempt as failed, as it does in Claude Code

### Requirement: Verification before a worker goes idle
For a `bobbin:bobbin-worker` session, OpenCode SHALL run the shared verify gate before the session goes idle. A failed check SHALL resume the same worker with the failure reason instead of notifying its parent. A passing check, a non-`done` result, or an exhausted budget SHALL allow the idle transition.

#### Scenario: Failed story step
- **WHEN** an OpenCode worker reports `RESULT: done` but a story step fails
- **THEN** the worker receives the failing step and output, continues in the same child session, and its parent receives no finished-worker result yet

#### Scenario: Checks pass
- **WHEN** an OpenCode worker reports `RESULT: done` and every gate check passes
- **THEN** the child session may go idle and the conductor may land the story

#### Scenario: Budget exhausted
- **WHEN** the failed-verification budget is exhausted and the worker finishes again
- **THEN** the gate allows the finish and the conductor counts the attempt as failed, regardless of its `RESULT` line

#### Scenario: Other agent goes idle
- **WHEN** a session that is not `bobbin:bobbin-worker` becomes idle
- **THEN** the verify gate does nothing

### Requirement: Required idle hook is checked
OpenCode support SHALL require the host API that can run the verify gate before idle. Setup SHALL report an unsupported host or missing hook, and `/bobbin:run` SHALL refuse to start without it.

#### Scenario: Unsupported OpenCode version
- **WHEN** OpenCode cannot register the required `experimental.idle` hook
- **THEN** setup marks the host unsupported and the run stops before changing git or `.bobbin/`

### Requirement: Worker permissions use the shared allow-lists
OpenCode SHALL evaluate worker shell, MCP and skill permissions only for `bobbin:bobbin-worker`. It SHALL apply the existing git rules and the `mcp` and `skills.worker` lists from the main checkout's `bobbin.yaml`, with the same failure modes as Claude Code.

#### Scenario: Worker tries to commit
- **WHEN** an OpenCode worker tries to run `git commit`
- **THEN** the action is denied with the reason that only the conductor commits

#### Scenario: Conductor uses git
- **WHEN** the main OpenCode session runs a git command
- **THEN** the worker guard does not restrict it

#### Scenario: MCP tool mapped from configuration
- **WHEN** `bobbin.yaml` lists `github/get_file_contents` and the worker calls that tool in OpenCode
- **THEN** the action is allowed, while other tools of that server are denied

#### Scenario: Invalid configuration
- **WHEN** the main checkout's `bobbin.yaml` is invalid and a worker calls an MCP tool or skill
- **THEN** the action is denied with the configuration error

### Requirement: Archive prompts cannot bypass the gate
For an OpenSpec archive prompt in OpenCode, the gate SHALL apply the shared archive decision. A blocked prompt SHALL be replaced before admission with an instruction to show the gate's reasons and not archive. An allowed prompt SHALL pass unchanged, and a gate error SHALL produce the same non-archive replacement.

#### Scenario: Unfinished change
- **WHEN** a user submits `/openspec-archive-change add-upload` and the change has unticked stories
- **THEN** the archive command is not admitted, and the session receives the reasons as an ordinary instruction instead

#### Scenario: Finished change
- **WHEN** the same prompt passes every archive check
- **THEN** the original prompt is admitted unchanged

#### Scenario: Alternate archive name
- **WHEN** a user submits `/opsx/archive`, `/opsx:archive` or `/opsx-archive` for an unfinished change
- **THEN** the gate applies the same non-archive outcome

### Requirement: Host-aware repository setup
OpenCode setup SHALL check the tested host version, the required hook, OpenSpec's OpenCode skills, model mappings, available models and MCP servers. It SHALL show OpenCode V2 permission rules for the user to review and SHALL NOT write OpenCode configuration.

#### Scenario: OpenSpec skills missing
- **WHEN** OpenSpec's propose or archive skill is unavailable to OpenCode and the user approves initialization
- **THEN** setup runs the documented OpenCode initialization and leaves the repository's own skill files untouched

#### Scenario: Permission rules shown
- **WHEN** setup finds missing worker permissions
- **THEN** it shows ordered OpenCode V2 rules and their destination, and writes no `opencode.json` or `opencode.jsonc` file

#### Scenario: MCP server unavailable
- **WHEN** `bobbin.yaml` names an MCP server that OpenCode does not provide
- **THEN** setup warns about that server and continues, as in Claude Code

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

### Requirement: OpenCode token fields remain accurate
The OpenCode report SHALL show input, output, reasoning and cache tokens without inventing cache lifetimes. OpenCode's single cache-write count SHALL NOT be labeled as a five-minute or one-hour count.

#### Scenario: Usage recorded
- **WHEN** an OpenCode assistant message records output, reasoning, cache-read and cache-write tokens
- **THEN** the report places each value in its corresponding field and leaves no cache-lifetime field

### Requirement: Headless OpenCode calls stop at questions
In a non-interactive `opencode run` session, Bobbin SHALL stop at the first point that needs a human answer. It SHALL preserve worktrees and parked lessons, and print the state and next step.

#### Scenario: Failed story without a person
- **WHEN** a story exhausts its attempts during `opencode run "/bobbin:run <change>"`
- **THEN** the run stops with the story, stage, reason and resume command, without starting more attempts

### Requirement: OpenCode privacy boundary is explicit
The adapter SHALL use OpenCode's in-process APIs for host data. The code of the OpenCode package SHALL NOT open its own network connection. Documentation SHALL distinguish host API access, model-provider traffic, package downloads and user-configured MCP traffic.

#### Scenario: User reads privacy documentation
- **WHEN** a user reads the privacy and safety page before installing for OpenCode
- **THEN** it names the session data the adapter reads, the SDK dependency and each network path that the host or a tool owns

#### Scenario: Network module added to the export
- **WHEN** a file of the adapter loads a network module of Node.js or calls `fetch`
- **THEN** a test fails

### Requirement: Context table in OpenCode reports
The OpenCode report SHALL show the context table and the view over all runs with the same rules, names and layout as the Claude Code report. It SHALL take calls, results and token counts from the session API. A failed `patch` call SHALL count for `edit` and for no file, because its input has no path field.

#### Scenario: Same sessions, same table
- **WHEN** a Claude Code run and an OpenCode run have the same calls, result texts and token counts
- **THEN** both reports show the same context table

#### Scenario: All runs in OpenCode
- **WHEN** a user runs `/bobbin:report --all` in OpenCode
- **THEN** the table covers every session of this repository that has a Bobbin worker as a child session

#### Scenario: Compacted session
- **WHEN** OpenCode returns only the messages since the last compaction of a session
- **THEN** the table counts those messages, and the report names the session as compacted

### Requirement: Gate blocks are marked and counted in OpenCode
On OpenCode, the block marker SHALL use the ID of the worker session as the agent ID. A block caused by an error of the gate itself SHALL carry the marker when it counts toward the budget. The OpenCode report SHALL count failed verifications from these markers with the same rules as the Claude Code report.

#### Scenario: Failed step in OpenCode
- **WHEN** the gate blocks an OpenCode worker once and the worker then passes
- **THEN** the report shows one failed verification for its story

#### Scenario: Error of the gate
- **WHEN** the gate fails with an unexpected error and resumes the worker
- **THEN** the message to the worker holds the error and the marker, and the report counts the block
