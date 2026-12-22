# Tasks

## 1. Setup works without the installer
Story: setup-installs
Paths: plugin/lib/setup.js, plugin/commands/setup.md, test/lib/setup.test.js, test/packaging/setup.test.js
Acceptance: `/bobbin:setup` names only commands and pages that work without a Bobbin clone, and offers the OpenSpec CLI and skills after a yes, as in design decisions 1 to 5

- [ ] 1.1 In `machineChecks` of `plugin/lib/setup.js`, replace the installer texts with the `fix` texts of design decision 2. Remove `installer`, `installerFix` and the `platform` option, also from the comment above `checkSetup`. Keep the states and `machineReady` as they are.

  Verify with tests in `test/lib/setup.test.js`, named `@setup-without-installer.setup-installs ...`: each item that is not ready has exactly the `fix` of the table, with the versions from `tested-versions.json`; no `fix` contains `install/` or `Bobbin repository`. Replace the test "openspec missing has the installer fix per platform", and drop `platform` from the test helper.
- [ ] 1.2 In `plugin/commands/setup.md`, rewrite the end of section 1 and all of section 2 to follow the order in design decision 4. Use the `openspec init` command of design decision 2 in every case. Keep the list of new files from `git status --porcelain` before and after. State that setup never uses `sudo` and tries no second install method. Change the update line in section 7 as in design decision 5.

  Verify with tests in `test/packaging/setup.test.js`, named `@setup-without-installer.setup-installs ...`: the text has no `install.ps1`, `install.sh` or `installer`; it contains the `openspec init` command, `tested-versions.json`, both download pages, `sudo` and `claude plugin update bobbin@<marketplace>`; the `openspec init` command in the text equals the `fix` of `openspec-skills` from `checkSetup`. Update the existing test that expects `install.ps1` and `install.sh`.

## 2. Go points to setup
Story: go-hint
Paths: plugin/commands/go.md, test/packaging/go.test.js
Acceptance: `/bobbin:go` names a missing OpenSpec skill and points to `/bobbin:setup`

- [ ] 2.1 In the section "Missing skills" of `plugin/commands/go.md`, replace the pointer to the installer with a pointer to `/bobbin:setup`, which offers to install the skills. Keep the stop.

  Verify with a test in `test/packaging/go.test.js`, named `@setup-without-installer.go-hint ...`: the section "Missing skills" contains `/bobbin:setup` and both skill names, and the whole text has no `installer` and no `install --check`.
