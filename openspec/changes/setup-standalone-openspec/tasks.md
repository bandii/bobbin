# Tasks

## 1. Setup text for a missing OpenSpec and an older standalone CLI
Paths: plugin/commands/setup.md, test/packaging/setup.test.js
Acceptance: the text of `/bobbin:setup` offers the install of a missing `openspec` without a contradiction, and names the update command and the second copy for an older standalone CLI

- [ ] 1.1 In section 1 of `plugin/commands/setup.md`, stop only when the item `git` or `node` is `missing` or `too-old`. Say that a missing `openspec` or `openspec-skills` goes on to section 2 (design decision 2).

  Verify with a test in `test/packaging/setup.test.js`, named `@setup-standalone-openspec ...`: the text no longer contains "When `machineReady` is false"; section 1 names `git`, `node` and "section 2" in the stop rule.
- [ ] 1.2 In section 2, step 2, add the case of an older standalone CLI (design decision 1). Name the exception in the opening rule about other checks. Say that setup does not run `openspec install`.

  Verify with a test of the same name: section 2 contains `openspec version`, `standalone`, `openspec install <tested version>`, "second copy" and `PATH`.
