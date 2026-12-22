# Proposal

## Why

Bobbin runs hooks, reads Claude Code's saved sessions for its report, and blocks some tool calls of its workers. The README says little about this. A user must be able to see it before the install. Anthropic's Software Directory Policy also asks for clear behavior, a support contact, troubleshooting help and at least three example prompts.

## What Changes

- A new file `docs/privacy-and-safety.md` says in plain words what Bobbin reads, writes, runs and blocks, and what leaves the machine.
- The README links to the file near the top, before the install commands, and again under "Docs".
- The README gets three example prompts and a "Help" section with the support contact.
- The quick start gets a "Troubleshooting" section.
- `plugin.json` and `marketplace.json` get links for the listing: home page, repository, documentation, support and privacy.
- Tests keep the main claims true, for example that no plugin code opens a network connection.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugin-packaging`: new requirements for the privacy and safety file, the help for users, and the listing links.

## Impact

- New files: `docs/privacy-and-safety.md`, `test/packaging/publishing-info.test.js`.
- Docs: `README.md`, `docs/quick-start.md`.
- Manifests: `plugin/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`.
- No behavior of Bobbin changes.
