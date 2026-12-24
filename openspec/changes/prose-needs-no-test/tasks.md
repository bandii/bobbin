# Tasks

## 1. Prose stories need no tagged test

Story: prose-no-test
Paths: plugin/lib/gate.js, test/lib/gate.test.js, test/lib/epic-merge.test.js, plugin/agents/bobbin-worker.md, plugin/skills/planning/SKILL.md, openspec/config.yaml, docs/design.md

- [ ] 1.1 Make `hasTaggedTest` in `plugin/lib/gate.js` return true when every changed file ends in `.md`. Verify with tagged tests in `test/lib/gate.test.js`: prose only passes, prose with a failing step blocks, prose with code blocks.
- [ ] 1.2 Add a tagged test in `test/lib/epic-merge.test.js` that a prose-only story in a component with `tests` globs merges. Verify that the test passes.
- [ ] 1.3 Change rule 3 in `plugin/agents/bobbin-worker.md`: a story that changes only `.md` files needs no test; never write a test of prose wording. Verify by reading the diff; write no test for this text.
- [ ] 1.4 Add the planning rule to step 5 of `plugin/skills/planning/SKILL.md`, and to the task rule in `openspec/config.yaml`. Verify with `openspec validate prose-needs-no-test`; write no test for this text.
- [ ] 1.5 Describe the exception in the verify gate section of `docs/design.md`. Verify that `node --test test/packaging/docs.test.js` passes.
