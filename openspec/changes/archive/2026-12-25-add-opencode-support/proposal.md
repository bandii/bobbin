# Proposal

## Why

Bobbin currently runs only inside Claude Code. Users who choose OpenCode need the same verified story runs without a separate implementation or a second source of truth.

## What Changes

- Keep the Claude Code plugin in `plugin/` as the baseline, always. Existing Claude commands, hooks and model aliases keep their behavior.
- Add a separate npm package, `@bandii/bobbin`, in `export/opencode/`. It holds everything that is specific to OpenCode V2: the adapter, the prompts, the SDK dependency and the tested OpenCode versions.
- Copy the shared code from `plugin/` into the package when it is packed. The packed package runs without the `plugin/` folder. `plugin/` never refers to `export/`.
- Reuse the current configuration, story parsing, git operations, verification tiers, retry decisions and report calculations. OpenCode and Claude runs use the same `bobbin.yaml`, `tasks.md`, branches and `.bobbin/` scratch folder.
- Add optional OpenCode model references to `bobbin.yaml`. They map the existing model aliases to `provider/model` references, with an optional variant. Claude ignores this mapping.
- Add OpenCode setup to the package, and a host choice to the optional machine installer. Claude remains the default install target; users can also select OpenCode or both hosts.
- Add an OpenCode report reader that uses the host's session API. It does not read Claude transcripts or open the OpenCode database.
- Document installation, permission rules, privacy differences and the tested OpenCode version. Add package, unit and host-loading checks.
- Target OpenCode V2 only. Do not add an OpenCode V1 adapter, a separate CLI, a runner, a daemon, a ticket store or a Bobbin state file.
- Build and test the package in this change. The human publishes it to npm by hand.

## Capabilities

### New Capabilities

- `opencode-host`: Defines native OpenCode registration, worker dispatch, verification, guards, archive handling, model resolution, session reports and headless behavior.

### Modified Capabilities

- `plugin-packaging`: Adds the OpenCode export package, its copy rules, its bounded SDK dependency and its tested host versions. The rules for the Claude plugin folder do not change.
- `project-config`: Adds validated OpenCode model references while preserving the existing role aliases and strength order.
- `project-setup`: Checks and initializes the selected host, and shows that host's permission rules and MCP guidance.
- `installer`: Adds an explicit host choice for OpenCode or both hosts while keeping Claude as the default.

## Impact

- **Packaging:** `export/opencode/` is new. `plugin/` gets no npm manifest, no SDK and no OpenCode folder. The Claude manifest and marketplace stay as they are.
- **Dependencies:** Only the export package uses the official `@opencode/plugin` SDK. Claude hooks and scripts still need only Node.js and the bundled YAML reader.
- **Shared code:** `plugin/lib/` gets three small additions: validation of `opencode.models`, report fields for full model references and OpenCode tokens, and an option to replace the Claude-specific setup checks.
- **OpenCode APIs:** The adapter uses command, agent and skill transforms, permission and prompt hooks, `experimental.idle`, model discovery and session read APIs from OpenCode V2.
- **Bobbin's own config:** `bobbin.yaml` needs an `export` component before this change can run. The human adds it; `design.md` has the text.
- **Documentation and checks:** Installation, setup, quick start, design, privacy and manual host checks cover both hosts.
- **Versions:** The initial target is OpenCode and `@opencode/plugin` 2.6.7. `experimental.idle` is required, so version and hook checks must fail clearly on an unsupported host.
