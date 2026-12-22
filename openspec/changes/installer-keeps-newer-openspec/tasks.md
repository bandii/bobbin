# Tasks

## 1. Installer keeps a newer OpenSpec
Story: installer
Paths: install/install.js, test/install/install.test.js, docs/quick-start.md
Acceptance: a newer openspec is reported as NEWER and never replaced, also with --yes; an older one is still offered the tested version

- [x] 1.1 In `install/install.js`, apply design decisions 1 to 4: the `newer` state and its `NEWER` label, the fix list without `newer` rows plus the "left as it is" line, `isBlocking`, and the summary fix text.

  Verify with tests in `test/install/install.test.js`, named `@installer-keeps-newer-openspec.installer ...`, using `fakeEnv` with `openspec: '2.5.0'` (tested 2.4.1):
  - With `--yes`: exit code 0, `installCalls()` holds no `npm` command, the output matches `OpenSpec CLI\s+NEWER, found 2\.5\.0, tested 2\.4\.1` and "left as it is", and the summary shows `NOT AS TESTED` and `npm install -g @fission-ai/openspec@2.4.1`.
  - Without options: no prompt is about OpenSpec (`f.prompts`), and the exit code is 0.
  - With `openspec: '2.3.0'` and `--yes`: `installCalls()` equals `['npm install -g @fission-ai/openspec@2.4.1']`.

  Update the existing test "openspec at another version is reported and offered" so it uses an older version (2.3.0) and expects `OTHER VERSION`. Run `node --test test/install/` and confirm all tests pass.
- [x] 1.2 In `docs/quick-start.md`, in the OpenSpec CLI row of the prerequisites table, add: "A newer OpenSpec is kept; the installer only warns."

  Verify: `grep -n "newer OpenSpec is kept" docs/quick-start.md` finds the row.
