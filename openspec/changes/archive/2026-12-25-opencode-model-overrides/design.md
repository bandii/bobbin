# Design

## Context

See `proposal.md` for the motivation. The Claude plugin currently contains `plugin/lib/opencode-models.js`. The shared validator calls it and returns parsed OpenCode references. This puts host-specific code in the Claude baseline.

The host check returns one entry per effective alias. The conductor resolves that alias when it starts a worker.

## Goals / Non-Goals

**Goals:**

- Keep the Claude plugin free of OpenCode model parsing.
- Keep one configuration file for both hosts.
- Add direct role references without moving shared orchestration into the OpenCode adapter.
- Keep old configurations and old report sessions readable.

**Non-Goals:**

- Add component-specific OpenCode model references.
- Change live progress reporting, client UI or JetBrains Air.
- Change Claude model selection, worker dispatch or prompts.
- Infer whether an arbitrary OpenCode model is stronger than another.

## Decisions

### 1. Keep OpenCode config parsing in the OpenCode package

Move `plugin/lib/opencode-models.js` to `export/opencode/lib/opencode-models.js`. Move its unit tests from `test/lib/` to `test/export/`.

The shared validator accepts the host-owned `opencode` keys at the top level and in components. It ignores their contents. It no longer returns `config.opencode` and has no OpenCode parser to import.

Add `export/opencode/lib/config.js` as the OpenCode config reader. It does the following:

1. Run the shared config checks.
2. Read the raw YAML through the shared loader.
3. Parse the top-level `opencode` block with the local model parser.
4. Reject an `opencode` block in a component.
5. Add the parsed references and errors to the shared result.

The OpenCode host check, setup and session report use this reader. Claude scripts keep the shared reader and ignore the host-owned blocks.

A parser option injected into the shared validator was rejected. It would keep an OpenCode integration point in the Claude baseline. The small adapter reader keeps the dependency in one direction: OpenCode uses shared code, never the reverse.

A package test protects the boundary. The plugin has no OpenCode model parser, and only the adapter config reader calls the shared validator directly.

### 2. Put role overrides and alias fallbacks in the existing map

A role key holds a full OpenCode reference. The existing `models` map stays Claude-only.

```yaml
models: { worker: sonnet, escalator: opus, fixer: opus }
opencode:
  models:
    worker: openai/gpt-6.1-mini
    escalator: openai/gpt-6.1-sol
    fixer: openai/gpt-6.1-sol
```

The OpenCode parser accepts the three role names and the four existing aliases. It keeps the same parsed reference shape for both. An unknown key fails OpenCode validation.

A component keeps its Claude `models` overrides. OpenCode rejects a component `opencode` block. Claude ignores that foreign block. This avoids a second component-selection algorithm.

### 3. Resolve a role first, then its effective alias

The host check returns role entries for direct overrides. It returns alias entries only for roles without a direct override. Each entry has either `role` or `alias`, plus the existing reference and availability fields.

For example, a direct `worker` reference covers a component's `models.worker: haiku` and another component's `models.worker: opus`. Neither alias then needs an OpenCode mapping. An `escalator` without a direct override still uses the effective alias selected by the existing story rules.

The conductor chooses `worker`, `escalator` or `fixer` exactly as it does now. It prefers that role's checked reference. Otherwise it uses the checked reference of the alias from `epic.js prepare`. A component-fixer attempt uses the `fixer` role.

The command and skill prompts state this order. Setup and scan propose role references first and mention alias mappings only as the compatibility fallback.

### 4. Record the role in new worker instructions

The conductor appends one line to the worker brief:

```text
MODEL_ROLE: worker
```

The allowed values are `worker`, `escalator` and `fixer`. The worker needs no new result line.

The OpenCode report reads this line and gives the shared report an optional numeric model rank. Worker and component-fixer attempts have rank 0. Escalator attempts have rank 1. The shared report prefers this rank over the alias rank when it exists.

Old sessions have no role line. Their reports keep the existing alias-mapping behavior. This also lets two roles use the same model reference without losing the escalation flag in new reports.

### 5. Keep Claude prompt twins unchanged

The changed prompts are OpenCode-specific commands and skills. Their Claude twins need no matching behavior. The Claude scan and conductor prompts stay unchanged, so the prompt fingerprints stay unchanged.

## Risks / Trade-offs

- [An OpenCode caller can accidentally use the shared config reader] → Keep one OpenCode reader and test the import boundary.
- [Claude no longer rejects a malformed OpenCode block] → Make this host boundary explicit. OpenCode still rejects the block before a run.
- [Old report sessions cannot identify a direct role] → Use alias fallback for old sessions and `MODEL_ROLE` for every new attempt.
- [Global role overrides remove component model differences in OpenCode] → Keep this explicit in the documentation. Component-specific host references are out of scope.

## Migration Plan

Existing alias-only configurations work without changes. Users can replace alias entries with role entries one role at a time.

Valid configurations need no migration for the parser move. Claude becomes less strict about malformed foreign blocks. OpenCode remains strict.

Before rolling back to an older Bobbin version, restore alias mappings for every direct role. An older OpenCode parser does not accept role keys.

## Manual Checks

Use a scratch repository and a stable prepared copy of `export/opencode/`. Do not load the copy being edited.

1. Set different models for `opencode.models.worker` and `opencode.models.escalator`. Leave the Claude aliases unchanged. Run a story that escalates once. Confirm both child sessions use the direct role references. Confirm the report shows both full references and marks escalation.
2. Repeat with alias mappings only. Confirm the old configuration starts workers without a migration.
