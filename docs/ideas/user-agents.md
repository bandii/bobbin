# Idea: user-defined agents

**Status:** Parked idea, not designed or specified
**Date:** 2026-12-17
**Related:** `tests: none` components in `bobbin.yaml` ([design §5.1](../design.md)), the `bobbin-worker` agent ([design §7](../design.md)), the verify gate ([design §9](../design.md)).
**Question to come back to:** Should a repository be able to add its own agents to Bobbin, for work the test-driven worker does not fit?

## Why it came up

Every component now declares `tests`: globs, or `tests: none`. A `tests: none` component, such as `docs/`, gets no tagged-test check, so its stories pass the gate on their story steps alone, or with no checks when it has none. That is a known gap: a docs story can merge with broken links or a wrong command, and the worker that wrote it was tuned for code and tests.

An example:

```
Change add-csv-export, story docs: "document the export button in docs/guide.md"
  component docs: tests: none, no story steps
  worker: writes the page, finishes with RESULT: done
  gate: no checks for docs, so it lets the worker finish
```

A docs writer with its own instructions and its own checks (a link checker, a spell checker, running each documented command) would fit better.

## Options, from least to most effort

### 1. Checks only (no new agent)

A `tests: none` component may still have `story` steps, for example a link checker. The gate already runs them. This needs nothing new and covers "the docs are not broken", but not "the docs are written well".

### 2. An agent per component in `bobbin.yaml`

```yaml
components:
  docs:
    paths: ["docs/**"]
    tests: none
    agent: docs-writer          # a subagent from the repo's .claude/agents/ or another plugin
    story:
      - { name: links, cmd: ["npx", "markdown-link-check", "docs/guide.md"] }
```

- The conductor starts `docs-writer` instead of `bobbin-worker` for stories in that component.
- The agent must follow the worker contract: edit files only, end with `STORY:` / `RESULT:` / `REASON:`.
- The hooks identify workers by `agent_type`, so `verify-gate` and `worker-guard` would need to accept the configured agents too.

### 3. Agents as a plugin extension

Other plugins provide agents that Bobbin discovers. That is more flexible, but it means a plugin API, which Bobbin has avoided so far.

## Where to draw the line (current view)

- Option 1 works today and should come first.
- Option 2 is the smallest real step. It changes the worker identity check in the hooks, which are Bobbin's only hard guards. Getting that wrong would let an unknown agent bypass the gate.
- Option 3 conflicts with keeping Bobbin minimal.

## Open questions

- How does a hook tell a configured agent from any other subagent, when the agent comes from the repo or another plugin? A plugin-qualified `agent_type` would have to be listed in `bobbin.yaml`.
- Should a custom agent get the escalator and fixer models like the worker, or one model only?
- Do custom agents need their own result values beyond `done | blocked | failed`?
- How does `/bobbin:report` show them?
