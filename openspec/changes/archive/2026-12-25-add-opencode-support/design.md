# Design

## Context

See `proposal.md` for the motivation and `specs/` for the behavior contract.

Bobbin's git operations, story parser, verification steps and report calculations are already shared Node.js code. The Claude dependency sits in prompts, hook input, model dispatch, setup and transcript reading. OpenCode V2 has native plugin transforms and hooks, but its API differs from Claude Code.

The Claude plugin in `plugin/` is the baseline, always. OpenCode gets a separate export that is built from it.

The initial target is OpenCode and `@opencode/plugin` 2.6.7. The design uses the V2 `experimental.idle` hook because it can resume a worker before its parent sees an idle result. OpenCode V1 is not supported.

## Goals / Non-Goals

**Goals:**

- Keep one implementation of deterministic run behavior, in `plugin/`.
- Keep the OpenCode export in its own folder and its own npm package.
- Keep Claude Code behavior unchanged without an npm install.
- Add a native OpenCode adapter with equivalent gates and reports.
- Keep `bobbin.yaml`, `tasks.md` and git compatible across hosts.
- Pin and check every host API that the port needs.

**Non-Goals:**

- Do not build a second orchestration engine or a persistent Bobbin service.
- Do not port other Claude plugins, OpenCode V1, TUI parts or GUI parts.
- Do not infer model strength from provider names or full model IDs.
- Do not read or write OpenCode's database.
- Do not install anything during a Claude hook or a Bobbin run.
- Do not publish to npm from this change or from CI. The human publishes.
- Do not support an install straight from the GitHub folder. Git does not hold the copied files.

## Decisions

### 1. Put OpenCode in its own npm package, `export/opencode/`

Use this layout:

```text
plugin/                    # Claude plugin, the baseline
export/opencode/           # npm package @bandii/bobbin
  package.json
  package-lock.json
  .gitignore               # generated/ and node_modules/
  LICENSE
  tested-versions.json     # opencode and opencodePlugin only
  index.ts                 # Plugin.define and registrations
  lib/                     # CommonJS adapter logic, testable with node:test
  commands/ skills/ agents/  # OpenCode prompts
  scripts/prepack.js       # copies the shared code; not in the package
  generated/               # the copy; in the package, not in git
test/export/               # tests of the export
```

The manifest has the Claude manifest's version, the MIT license and these fields:

```json
{
  "name": "@bandii/bobbin",
  "type": "commonjs",
  "exports": { ".": "./index.ts" },
  "files": ["index.ts", "lib", "commands", "skills", "agents", "generated", "tested-versions.json"],
  "scripts": { "prepack": "node scripts/prepack.js" },
  "dependencies": { "@opencode/plugin": "2.6.7" }
}
```

References go one way. The copy script and the tests of the export may read `plugin/`. Nothing in `plugin/` may name `export/`.

Only the thin entrypoint uses TypeScript and ESM. It loads the CommonJS modules with `createRequire`.

**Why:** Each host installs only its own parts. The existing rule "no `package.json` in `plugin/`" and its test stay true.

**Alternatives rejected:** One dual-host `plugin/` folder would mix the SDK and OpenCode prompts into the baseline. A fork would duplicate the core. A root npm package would include unrelated development files.

### 2. Copy the shared code when packing

`scripts/prepack.js` runs before `npm pack` and `npm publish`. It does these steps:

1. Compare the version in `package.json` with `plugin/.claude-plugin/plugin.json`. Stop with both versions when they differ.
2. Delete `generated/`.
3. Copy `plugin/lib/`, `plugin/scripts/` and `plugin/tested-versions.json` into `generated/`, unchanged. The license of the bundled YAML reader comes with `lib/vendor/`.

The copy keeps the relative layout, so the shared modules find each other and their version file. The adapter loads shared code only from `generated/`.

The copy holds all of `lib/` and `scripts/`, not a chosen list. Some copied modules, such as the Claude transcript reader, stay unused in OpenCode. They are loaded because `report.js` requires them, but the adapter never calls them. A chosen list would break whenever a shared module gains a new `require`.

The script also exports its copy function with a target folder. The tests use it to stage a whole package in a temporary folder. So test files that run in parallel never write to the same `generated/` folder.

**Why:** The published package needs nothing from `plugin/` at runtime, and the repository holds one source for shared code.

**Alternatives rejected:** Imports from `../../plugin` break in an installed package. Symlinks do not survive packing and are awkward on Windows. A committed copy could drift from the source.

### 3. Keep the SDK and network rules at the export boundary

Only `export/opencode/index.ts` imports `@opencode/plugin`. The adapter modules in `lib/` receive the host context as an argument, so the tests need no npm install.

The existing inventory and privacy checks for `plugin/` do not change. The export gets the same checks: no network modules, `fetch`, WebSockets or remote git operations. Its `index.ts` may import only the SDK, Node built-ins and files of the package.

Record `@opencode/plugin` and the OpenCode CLI in the third-party table:

| Tool | Data check | License check | Use |
|---|---|---|---|
| `@opencode/plugin` 2.6.7 | The SDK provides in-process host APIs. Bobbin adds no analytics or reporting. Package installation creates npm download requests | MIT; check the licenses of its dependencies before the first publication | Native adapter |
| OpenCode CLI 2.6.7 | Host telemetry and model traffic are user settings, as with Claude Code. Bobbin does not change them | MIT | Host and manual loading check |

`index.ts` stays thin. It registers commands, skills and the worker through transforms. It registers permission, prompt and idle hooks. It reports an unsupported host when a required registration fails.

The worker has ID `bobbin:bobbin-worker` and mode `subagent`. Skills keep their Claude IDs. Commands keep their `/bobbin:` names. Bobbin does not select a default agent or model.

**Why:** OpenCode schemas accept string IDs, so shared prompts and allow-lists can retain their names. A loading smoke test will confirm this contract.

### 4. Write OpenCode prompts by hand

The Claude prompts in `plugin/` do not change. The export has its own prompts for host tool names and setup behavior. They call the copied scripts in `generated/scripts/` with absolute paths.

The OpenCode conductor uses the `subagent`, `skill` and `question` tools. It uses `shell` instead of `Bash`. It passes full model references to workers. It uses `AGENTS.md` and other instructions that OpenCode loads, including OpenCode's documented `CLAUDE.md` fallback.

Do not copy the Claude prompts, generate prompts or translate Claude text at runtime. Keep host-specific text thin and deterministic rules in Node.js. When a run rule changes in a Claude prompt, change the OpenCode prompt in the same change.

**Why:** The Claude prompts name Claude tools and behavior. Explicit prompts are easier to audit than fragile text replacement.

**Trade-off:** Prompt wording can drift. Packaging tests check registration and file structure, not prose. The shared script tests protect the behavior that must not drift.

### 5. Resolve model aliases through `opencode.models`

Extend the normalized config with an optional map:

```yaml
models: { worker: sonnet, escalator: opus, fixer: opus }
opencode:
  models:
    sonnet: anthropic/claude-sonnet-5-5#high
    opus: anthropic/claude-opus-5-6#high
```

`bobbin.yaml` is shared, so its validator in `plugin/lib/` must know this map. The existing validator continues to rank aliases. A new parser validates and splits each full reference at the first `/` and the optional last `#`. Claude never resolves this map.

The adapter exposes a `bobbin.host.check` tool and uses the same helper during command preflight. It reads host version, hook status, skills, MCP servers and available models through `ctx`. Before a run, it validates every effective role alias against `ctx.model.list()` and returns the resolved references to the conductor. `/bobbin:go` performs the same check before its run step.

A missing or unavailable mapping stops before `epic.js start`. A later dispatch failure follows the normal failure dialogue. The parent session's model remains unchanged.

**Why:** Users can select any OpenCode provider without losing Bobbin's deterministic strength order. Requiring only effective aliases keeps partial maps useful.

**Alternatives rejected:** Alias matching against model IDs is ambiguous across providers. Full references in `models.worker` would break Claude. Numeric strength settings would duplicate the existing alias order.

### 6. Run the verify gate in `experimental.idle`

Register `ctx.session.hook("experimental.idle")` and apply this flow only to `bobbin:bobbin-worker`:

1. Return while the event lists background work.
2. Read the worker session and its messages through `ctx.session.get` and `ctx.session.context`.
3. Build the shared gate input from the session ID, repository directory and final assistant text.
4. Call the shared `gate.decide` logic with that input. The gate code does not change.
5. On a block, pass the reason to `ctx.session.prompt` inside the hook. The same worker continues before it can go idle.
6. On an allow, return without adding input.

Use the OpenCode session ID as the gate counter key. The existing `.bobbin/gate/` files and exhausted-budget decision remain authoritative. Gate errors block the worker.

OpenCode documents that input admitted by this hook runs in the same execution instead of the session going idle. This prevents the parent from landing an unverified `done`; no receipt file or polling loop is needed.

Treat `experimental.idle` as a required compatibility point. OpenCode 2.6.7 or newer may run only when registration succeeds. Setup warns on a newer, untested host; a missing hook fails closed.

**Alternatives rejected:** Event polling can race the parent notification. A verified-result receipt would add state and a second protocol. Letting workers finish unverified would break Bobbin's main guarantee.

### 7. Enforce the worker guard through permission evaluation

Register `ctx.permission.hook("evaluate")` and ignore events whose agent is not `bobbin:bobbin-worker`.

- For `shell`, pass command resources through the existing `findBlockedGit`. Set `effect: deny` and the shared reason on a match. Unexpected git-parser errors fail open.
- For MCP, map `server` and `server/tool` entries to V2 action names. Server entries allow every action of that server. Tool entries allow one exact action. Invalid configuration fails closed.
- For `skill`, compare the resource with the existing list and the `bobbin:` exclusion. Invalid configuration fails closed.

The adapter maps the names itself, so `plugin/lib/mcp.js` does not change. Use OpenCode's normalization for MCP action names: keep letters, digits, `_` and `-`, and replace other characters with `_`.

**Why:** Permission evaluation supplies the agent, action and denial channel in one hook. Tool hooks would need a separate rejection mechanism and would not cover every permission path.

### 8. Replace blocked archive prompts before admission

Register `ctx.session.hook("prompt")`. Pass recognized archive prompts and the session directory to the existing `decideArchive`.

When blocked, replace the prompt text with an ordinary instruction that lists the reasons and forbids archiving. Remove archive skill attachments so the replacement cannot invoke the archive through an attachment. Mark the metadata as an archive-gate block. Allow other prompts unchanged. Errors fail closed through the same replacement.

OpenCode also has the nested command form `/opsx/archive`. The adapter rewrites it to `/opsx:archive` before it calls the shared code, and uses the typed name in the message. The shared recognizer does not change.

**Why:** The V2 prompt hook has no typed rejection API. Replacing text and archive attachments prevents both command execution and skill activation.

**Trade-off:** This is not a native rejection response. Tests must prove that neither the original command nor an archive skill survives admission.

### 9. Read OpenCode reports through the session API

Implement an OpenCode session reader in the export, not in the Claude transcript reader. The shared `collect` already accepts replacements for its session functions, so the adapter passes its own. The reader paginates `ctx.session.list` for the repository and reads candidate contexts with `ctx.session.context`.

- Find conductor sessions from `/bobbin:run`, `/bobbin:go` and conductor skill activity.
- Link workers with `parentID`, `agent`, story lines and message times.
- Convert messages, tools, forms, model references, token usage and timestamps into the existing report input records.
- Keep the alias beside the full reference of each attempt. The alias decides escalation; the reference is shown.
- Share attempt counting, time intervals, tier outcomes, totals and report composition with Claude.

Extend the usage representation with optional `reasoning` and `cacheWrite` fields. Claude keeps its current cache-lifetime columns. OpenCode renders input, output, reasoning, one cache-write column and cache reads. It never invents a cache lifetime.

The native `/bobbin:report` executor computes and returns the Markdown through `ctx.session.synthetic`; it does not need a model step. With `--save`, the adapter writes the same change file in the same form. A test compares both hosts' files. Unknown changes and errors keep their existing meanings.

**Why:** The public host API is stable input for the tested version. Direct database reads would require a new dependency and tie Bobbin to storage internals.

### 10. Make setup and installation native to each host

The shared `checkSetup` covers Git, Node.js, OpenSpec, story rules, lessons and `bobbin.yaml`. Today it also reads Claude's skill folders and settings. Add an optional `host` argument that replaces those two checks and the permission rules. Without it, the Claude checks run as today.

The adapter passes OpenCode versions of these checks. So OpenCode setup never reads Claude settings, and `plugin/` holds no OpenCode code for setup.

OpenCode setup uses `openspec init --tools opencode --scope global --no-animation --no-copilot-cloud`. It shows ordered V2 permission objects and never writes host settings. It proposes model mappings in chat; only the approved scan flow may add them to `bobbin.yaml`.

The optional installer parses `--host` before doing work. With no flag it behaves as today. OpenCode installation uses the shown command `opencode plugin add @bandii/bobbin@<version>`, only after consent. The version comes from `export/opencode/package.json` in the same clone. `--host both` shares common checks but reports two host results. `--check` never installs or edits anything.

### 11. Test the export in layers

- Put the tests of the export in `test/export/`. Tests of shared code stay in `test/lib/`.
- Add `node:test` coverage for config parsing, model resolution, event mapping, permission decisions, prompt replacement, session conversion and report rendering. Use fake host contexts and repositories.
- Run the adapter tests against a staged package in a temporary folder, not against the source folder. A missing copied file then fails a test.
- Pack the export with `npm pack`, unpack it outside the repository and start its shared scripts. Check its contents and version.
- Keep every existing Claude test running. The existing inventory test already rejects a `package.json` or `node_modules` in `plugin/`.
- Keep the existing CI workflow unchanged. `node --test` runs the new tests without an npm install.
- Use `@opencode/cli` 2.6.7 for the manual loading smoke check.
- Keep live worker, prompt and interactive behavior in `## Manual checks`, not worker tasks.

### 12. The human publishes the package

This change builds and tests the package. The human publishes it after the manual checks:

1. Bump the version in the Claude manifest, the export's `package.json` and its `package-lock.json`.
2. Run `npm pack` in `export/opencode/` and check the file list.
3. Run `npm publish --access public` in `export/opencode/`.

Until the first publication, OpenCode users load the export from a clone. They run `npm ci` and `node scripts/prepack.js` in `export/opencode/` and name that folder in their OpenCode configuration.

**Why:** A publication cannot be fully undone. An automatic publication would also need an npm token in CI.

## Before the run

`bobbin.yaml` belongs to the human. Add this component and commit it before `/bobbin:run add-opencode-support`:

```yaml
  export:
    notes: "The OpenCode npm package. It copies shared code from plugin/ when packed; plugin/ never refers to it."
    paths: ["export/**", "test/export/**", "docs/**", "README.md"]
    tests: ["test/export/**"]
    depends_on: [plugin]          # prepack.js copies plugin/lib and plugin/scripts
    story:
      - { name: test, cmd: ["node", "--test", "--test-name-pattern", "@{change}( |$)", "test/export/*.test.js"] }
    component:
      - { name: test, cmd: ["node", "--test", "test/export/*.test.js"] }
```

Also change `depends_on` of the `install` component to `[plugin, export]`, because the installer reads the export's versions. Change the top-level `notes` too: they say that there is no `package.json` anywhere. The new text is "no `package.json` and no `node_modules` outside `export/opencode/`".

## Risks / Trade-offs

- **`experimental.idle` changes after 2.6.7** → Pin the SDK, check registration before runs, fail closed and run the manual gate check on upgrades.
- **A change in `plugin/` breaks the export unnoticed** → The `export` component depends on `plugin`, and its tests run against a fresh copy.
- **A stale copy is loaded during development** → Rebuild `generated/` before a local load; `npm pack` and `npm publish` always rebuild it.
- **OpenCode prompts drift from Claude prompts** → Keep deterministic behavior in shared libraries and review both prompt sets with every run-rule change.
- **Archive replacement leaves an activation path** → Clear archive skill attachments and test text, skills and metadata after the hook.
- **Session records differ from Claude records** → Use fixtures for every required field and show `missing` instead of zero when evidence is absent.
- **SDK installation expands the dependency tree** → Allow it only in the export, pin versions, inspect licenses and keep Claude dependency-free tests.
- **Colon IDs or command names are rejected by a host build** → Make the loading smoke check a release gate; do not silently rename IDs because shared allow-lists depend on them.
- **A newer host is compatible but untested** → Warn and continue only when all required registrations and the loading smoke check pass.
- **Guards are mistaken for a security boundary** → Retain the existing warning. Permission hooks catch honest mistakes; the conductor's diff check remains the final scope guard.

## Migration Plan

1. The human adds the `export` component to `bobbin.yaml`.
2. Land the three shared additions in `plugin/lib/` while running the full Claude test suite.
3. Add the export package and its adapter. Existing Claude users need no migration and no npm install.
4. Run the manual host checks before archiving the change and before each host upgrade.
5. The human publishes the package. OpenCode users install it, run `/bobbin:setup`, review model mappings and add native permissions.
6. To roll back, remove the OpenCode package. An older Bobbin ignores the `opencode:` block with a warning. Keep `tasks.md`, branches and `.bobbin/` intact.

A run can resume on the other host because its durable state is unchanged. Attempt counts, held stories and the epic lock remain session-local and restart there.

## Manual checks

Run these checks after the epic merges and before archiving it. Use stable copies outside every worktree: `<stable>/plugin` for Claude Code, and `<stable>/opencode` for OpenCode. To make the second one, run `npm pack` in `export/opencode/`, unpack the file there and run `npm install --omit=dev --ignore-scripts` in it.

Prepare a scratch repository with two independent stories, one story with an initial red test, tagged Node tests and full-suite checks. Map its worker and escalator aliases to available OpenCode models. Point `.opencode/opencode.jsonc` at `<stable>/opencode` with an absolute path.

1. **Claude regression.** In the scratch repository, run `claude --plugin-dir <stable>/plugin -p "/bobbin:run demo"`. Confirm the existing Claude worker, verify gate and report work without `node_modules` in the stable copy.
2. **OpenCode inventory and setup.** Start OpenCode in the scratch repository and run `/bobbin:setup`. Confirm all commands, skills and the worker are listed. Confirm host checks, OpenSpec initialization and native permission output. Confirm no host settings are written by Bobbin.
3. **Verify gate.** Run `opencode run "/bobbin:run demo"` with the first story red. Confirm the same worker receives the failure and continues before its parent gets a result. Turn the test green through the worker and confirm only verified work lands.
4. **Parallel run and models.** Run the two-story change interactively. Confirm both child sessions use their own worktrees and mapped model references. Confirm one forced retry escalates to the mapped stronger alias and the epic finishes green.
5. **Worker guard and archive.** Ask a worker to commit and to call an unlisted MCP tool. Confirm both are denied while the conductor remains unrestricted. Submit an unfinished `/openspec-archive-change demo` prompt and `/opsx/archive demo`. Confirm neither archives or activates the archive skill. Confirm a finished change passes unchanged.
6. **Report and resume.** Save `/bobbin:report demo --save`. Confirm attempts, full model references, reasoning, cache fields and times against the host sessions. Resume the run once in Claude Code and confirm state comes from `tasks.md` and git.
7. **Headless question.** Run `opencode run "/bobbin:run demo"` with a story that exhausts its attempts. Confirm it stops at the first question, preserves worktrees and parked lessons, and prints the resume command.
