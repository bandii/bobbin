# Tasks

## 1. Installer entry
Story: installer
Paths: install/install.js, test/install/summary.test.js
Acceptance: the installer lists Compound Engineering as an optional companion and never installs it

- [x] 1.1 Add the entry of design decision 1 to `COMPANIONS` in `install/install.js`, after memsearch.

  Verify with tests in `test/install/summary.test.js`, named `@ce-companion.installer ...` and built like the memsearch test: with `--yes` and no plugin, the exit code is 0, the output shows "Compound Engineering plugin" as "optional, absent" with both install commands, and no install call holds `compound-engineering`; with the plugin installed and enabled, the line shows "ready". The memsearch test still passes.

## 2. Documentation
Story: docs
Depends: installer
Paths: docs/design.md, README.md
Acceptance: both files name Compound Engineering as an optional companion and link to its example page

- [ ] 2.1 In the installer paragraph of §4 in `docs/design.md`, name Compound Engineering (`compound-engineering@compound-engineering-plugin`) as the second companion. Say that Bobbin does not depend on it, and link to `docs/examples/compound-engineering.md`.

  Verify: `grep -n "compound-engineering@compound-engineering-plugin" docs/design.md` finds the paragraph.
- [ ] 2.2 In the Install section of `README.md`, add one or two sentences: the installer also lists two optional companions, memsearch and Compound Engineering, and does not install them. Link to the example page.

  Verify: `grep -n -i "optional companions" README.md` finds the text.
