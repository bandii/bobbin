# Example: Compound Engineering skills

This shows how to use skills of the Compound Engineering plugin with Bobbin. Bobbin has no code that depends on Compound Engineering; this page only documents one way to use skills.

A note in `bobbin.yaml` is enough to use a skill. For example, `notes: { worker: "When a test fails and the cause is not clear, use the skill compound-engineering:ce-debug." }` tells the workers when to call it, and without a `skills.worker` list a worker may call any skill except `bobbin:` skills. The `skills` map below is the optional strict form: it limits the workers to the listed skills.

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

- With the `skills.worker` setting, workers may call only the listed skills; `bobbin:` skills can never be listed or used. Without `skills.worker`, workers may call any skill except `bobbin:` skills. `skills: { worker: [] }` allows none. The `planning` list is a hint and is not enforced.
- If a note names a skill that `skills.worker` does not list, the guard blocks the call and the message names the `skills.worker` setting.
- Add a `Skill(<name>)` permission rule for each skill that a note or a list names yourself; `/bobbin:setup` shows the rules for the lists.
- With the strict form, list only skills that run inline for workers. A skill that runs in its own subagent is not checked by the guard, with or without `skills.worker`.
