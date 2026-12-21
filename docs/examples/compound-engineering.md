# Example: Compound Engineering skills

This shows a `skills` map for `bobbin.yaml` that uses skills of the Compound Engineering plugin. Bobbin has no code that depends on Compound Engineering; this page only documents one way to use the `skills` setting.

Checked against Compound Engineering version 3.32.2. Skills change between versions, so check each listed skill again after an update.

```yaml
skills:
  worker: [compound-engineering:ce-debug, compound-engineering:ce-simplify-code]
  planning: [compound-engineering:ce-doc-review]
```

## Why each skill fits

- `ce-debug` (worker): helps a worker find the cause of a failing test or error before it changes code. It reads and edits files only, which the worker rules allow.
- `ce-simplify-code` (worker): helps a worker tidy the code it just wrote, inside the story's allowed paths.
- `ce-doc-review` (planning): reviews the documents of a change while the planning step rewrites `tasks.md`. It belongs to planning, not to workers, because it starts subagents, and the guard does not check a worker's subagents.

## Skills left out

- `ce-work`, `ce-commit`, `ce-commit-push-pr` and `lfg` stay out. They commit, push or open pull requests, which the worker rules forbid. The git guard would block the commands, but there is no reason to offer the skills.

## Notes

- Workers may call only the `worker` list; `bobbin:` skills can never be listed. The `planning` list is a hint and is not enforced.
- Add a `Skill(<name>)` permission rule for each listed skill yourself; `/bobbin:setup` shows them.
- List only skills that run inline for workers. A skill that runs in its own subagent is not checked by the guard.
