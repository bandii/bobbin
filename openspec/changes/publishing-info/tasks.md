# Tasks

## 1. Privacy and safety file, README and help
Story: privacy-file
Paths: docs/privacy-and-safety.md, README.md, docs/quick-start.md, test/packaging/publishing-info.test.js
Acceptance: a user finds what Bobbin reads, writes, runs and blocks from a link above the install commands

- [x] 1.1 Write `docs/privacy-and-safety.md` with the headings of design decision 1 and the facts of the design's Context. Check each fact against the code first. Keep it to about one page, in plain words. Link to section 13 of `docs/design.md` for the limits of the guards.

  Verify with tests in a new `test/packaging/publishing-info.test.js`, named `@publishing-info ...`: the file names every script that `plugin/hooks/hooks.json` starts, `/bobbin:report`, `~/.claude/projects`, `.bobbin/`, `npm` and `OPENSPEC_TELEMETRY`; no `.js` file in `plugin/` loads `http`, `https`, `http2`, `net`, `tls`, `dgram` or `dns` (with or without `node:`) or calls `fetch(`.
- [x] 1.2 In `README.md`, add the "Before you install" line, the three example prompts, a "Help" section and the entry under "Docs", as in design decisions 1 and 2.

  Verify with tests in `test/packaging/publishing-info.test.js`, named `@publishing-info ...`: the first link to `docs/privacy-and-safety.md` stands before the first `claude plugin` command; the README has the three prompts and the issue page; every relative link in `README.md`, `docs/quick-start.md` and `docs/privacy-and-safety.md` points to an existing file.
- [x] 1.3 In `docs/quick-start.md`, add a "Troubleshooting" section before "Next" with the cases of design decision 2. Give for each case the message or sign, and what to do.

  Verify with a test in `test/packaging/publishing-info.test.js`, named `@publishing-info ...`: the section exists and names `/bobbin:setup`, `Paths:`, `.claude/settings.json` and `missing`.

## 2. Listing links in the manifests
Story: manifest-links
Depends: privacy-file
Paths: plugin/.claude-plugin/plugin.json, .claude-plugin/marketplace.json, test/packaging/inventory.test.js
Acceptance: the manifests hold the fields of design decision 3, and links to files of this repository point to existing files

- [ ] 2.1 Add the fields of design decision 3 to `plugin/.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`. Do not change `name`, `version`, `license` or `source`.

  Verify with a test in `test/packaging/inventory.test.js`, named `@publishing-info ...`: each field has the value of the table; each `blob/master/` link names an existing file; the marketplace owner and the plugin author are both `bandii`; no manifest has an `email`; `marketplace.json` has no `version`. Run `claude plugin validate . --strict` when `claude` is available, and say so when it is not.
