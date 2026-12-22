# Design

## Context

See proposal.md for the reason. The facts below come from the code on 2026-12-22. A worker writes the file from this list and checks each fact against the code again.

**Reads**

| What | Who | Detail |
|---|---|---|
| The repository and git history | commands, skills, workers | To plan, build and check stories |
| Each prompt you type | hook `archive-gate` | Only to see if it is an OpenSpec archive command. It stores nothing |
| Each `Bash`, MCP and `Skill` call | hook `worker-guard` | Leaves at once when the caller is not a Bobbin worker. It stores nothing |
| The last message of each subagent that stops | hook `verify-gate` | Leaves at once when it is not a Bobbin worker |
| Saved Claude Code sessions of this project | `/bobbin:report`, also when `/bobbin:go` starts it | Opens every session file of the project folder in `~/.claude/projects` to find the runs of the change. It takes times, token counts, model names, story names, results and the number of questions. It shows no text of the conversation |
| Allow rules in Claude Code settings | `/bobbin:setup` | To show which rules are missing. It never writes settings |

**Writes**: story and epic branches, commits and worktrees in git; `.bobbin/` (scratch data, ignored by git); ticks in `tasks.md`; after a question also `bobbin.yaml`, `openspec/config.yaml` and `openspec/lessons.md`; `bobbin-report.md` with `--save`. Bobbin never pushes.

**Runs**: `git`; the commands in `bobbin.yaml`, with the user's own rights; after a yes in setup, `npm install -g @fission-ai/openspec` and `openspec init`.

**Leaves the machine**: nothing through Bobbin's own code. Claude Code sends prompts and code to the model as in every session, and workers are such sessions. `npm` downloads OpenSpec. OpenSpec sends anonymous usage data unless `OPENSPEC_TELEMETRY=0` is set. The user's own test commands can do anything.

**Blocks** (workers only, never the user's own session): git commands that write, MCP tools that `bobbin.yaml` does not list, `bobbin:` skills, and skills outside `skills.worker` when that list exists. `archive-gate` also stops an archive that the user types while the run is not finished.

## Goals / Non-Goals

**Goals:**
- One file answers "is it safe to install this?" in about one page.
- A test fails when a main claim is no longer true.

**Non-Goals:**
- Change what the report reads. See Risks.
- Legal text. The file describes behavior.
- A second copy of the limits of the guards. The file links to `docs/design.md`, section 13.

## Decisions

### 1. One file in `docs/`, linked at the top of the README

The file covers privacy and safety together, because a user asks both at the same time. Headings: "In short", "What Bobbin reads", "What Bobbin writes", "What Bobbin runs", "What leaves your machine", "What Bobbin blocks", "Lessons", "Remove Bobbin", "Report a problem".

In the README, one line stands between "Principles" and the commands of "Start": **Before you install:** see what Bobbin reads, writes and runs in [Privacy and safety](docs/privacy-and-safety.md).

"Lessons" says that `openspec/lessons.md` changes how later plans are made, that the user approves each line, and that deleting the file ends it. "Remove Bobbin" names `claude plugin uninstall` and the folder `.bobbin/`.

### 2. Help

- Example prompts in the README: `/bobbin:setup`, `/bobbin:go "export orders as CSV"` and `/bobbin:run add-csv-export`, each with one line on what happens.
- Support: `https://github.com/bandii/bobbin/issues`.
- Security problems: the "Report a vulnerability" button on the Security tab of the repository.
- Troubleshooting in the quick start: Node.js or OpenSpec missing; stories not valid; a worker asks for permission on each command; a story is held after failed attempts; the archive is blocked; the report shows `missing`.

### 3. Manifest fields

`plugin.json` gets:

| Field | Value |
|---|---|
| `displayName` | `Bobbin` |
| `author.url` | `https://github.com/bandii` |
| `homepage`, `repository` | `https://github.com/bandii/bobbin` |
| `documentationUrl` | `https://github.com/bandii/bobbin/blob/master/docs/quick-start.md` |
| `supportUrl` | `https://github.com/bandii/bobbin/issues` |
| `privacyPolicyUrl` | `https://github.com/bandii/bobbin/blob/master/docs/privacy-and-safety.md` |

`marketplace.json` gets `owner.name` `bandii`, the same as the author in `plugin.json`, `owner.url` (`https://github.com/bandii`), and for the plugin entry `category: "development"` and `tags: ["openspec", "worktrees", "testing"]`. `claude plugin validate` 2.1.354 accepts all of these.

Left out on purpose:

- `version` in `marketplace.json`: `plugin.json` holds it, and two places can differ.
- `engines`: older Claude Code versions reject a manifest that has it.
- `network`: it only informs, and plugin code contacts no host.
- `email`: the issue page is the contact.
- The four listing links in `marketplace.json`: the validator allows them only in `plugin.json`.

### 4. Tests for the claims

A new test file checks facts that code can check: network modules, hook names, links and manifest fields. The bundled `js-yaml` is part of the network check. Prose is reviewed by the human.

## Risks / Trade-offs

- [Policy rule 1G says that software must not "query or extract data from Claude's memory, chat history". The report reads saved sessions] → This change makes the behavior clear, but it does not make it allowed. Ask Anthropic before the submission. If the answer is no, the report needs its own change. The user's own marketplace is not affected.
- [The links need a public repository and the branch `master`] → They work after the repository is public. Change them if the branch strategy renames the branch.
- ["Report a vulnerability" is off by default] → The human turns on private vulnerability reporting in the GitHub settings when the repository is public.
- [The file can become outdated] → The tests cover hooks, links and network use. Other claims need a review when a command changes.

## Manual checks

1. Read `docs/privacy-and-safety.md` once from start to end and confirm that you agree with every sentence.
2. After the repository is public, open each link of `plugin.json` in a private browser window.
