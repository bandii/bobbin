# Example: Compound Engineering skills

This shows how to use skills of the Compound Engineering plugin with Bobbin. Bobbin has no code that depends on Compound Engineering; this page only documents one way to use skills.

Checked against Compound Engineering version 3.32.2. Skills change between versions, so check each listed skill again after an update.

## Install

On Claude Code, the Bobbin installer names this plugin. Install it with `claude plugin marketplace add EveryInc/compound-engineering-plugin`, then `claude plugin install compound-engineering@compound-engineering-plugin`.

On OpenCode, install both plugins:

```text
opencode plugin add @bandii/bobbin@latest
opencode plugin add compound-engineering@git+https://github.com/EveryInc/compound-engineering-plugin.git
```

## Simple form: a note

A note in `bobbin.yaml` tells the workers when to use a skill:

```yaml
notes:
  worker: |
    When a test fails and the cause is not clear, use the skill compound-engineering:ce-debug.
    Stop after the fix: do not commit and do not open a pull request.
```

Without a `skills.worker` list, a worker may call any skill except `bobbin:` skills.

## Strict form: a list

The `skills` map is optional. Its `worker` list limits the workers to the listed skills.

```yaml
skills:
  worker: [compound-engineering:ce-debug, compound-engineering:ce-simplify-code]
  planning: [compound-engineering:ce-doc-review]
```

## Why each skill fits

- `ce-debug` (worker): helps a worker find the cause of a failing test or error before it changes code. At the end the skill wants to commit the fix. The note above tells it to stop before that. The git guard blocks the commit in any case.
- `ce-simplify-code` (worker): helps a worker tidy the code it just wrote, inside the story's allowed paths. The skill prefers review subagents. Workers cannot start any, so the skill does its reviews inline. Name the changed files in the call, because the work is not committed yet.
- `ce-doc-review` (planning): reviews the documents of a change while the planning step rewrites `tasks.md`. It belongs to planning, not to workers, because it needs subagents, and workers cannot start any.

## Skills left out

- `ce-work`, `ce-commit`, `ce-commit-push-pr` and `lfg` stay out. They commit, push or open pull requests, which the worker rules forbid. The git guard would block the commands, but there is no reason to offer the skills.

## Notes

- With the `skills.worker` setting, workers may call only the listed skills; `bobbin:` skills can never be listed or used. Without `skills.worker`, workers may call any skill except `bobbin:` skills. `skills: { worker: [] }` allows none. The `planning` list is a hint and is not enforced.
- If a note names a skill that `skills.worker` does not list, the guard blocks the call and the message names the `skills.worker` setting.
- Add a `Skill(<name>)` permission rule for each skill that a note or a list names. `/bobbin:setup` shows the rules for the lists, but not for skills in notes.
- With the strict form, list only skills that run inline for workers. A skill that runs in its own subagent is not checked by the guard, with or without `skills.worker`.
