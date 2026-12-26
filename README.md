# Bobbin

**Status: beta (0.2.0).** It works and builds itself, but commands and settings can still change.

## What is Bobbin?

**Bobbin is a lightweight, verification-driven orchestration plugin for [Claude Code](https://code.claude.com/docs/en/setup) and [OpenCode](https://opencode.ai).**

It turns [OpenSpec](https://openspec.dev/) changes into executable stories, dispatches workers into isolated Git worktrees, and integrates their
results through a controlled, sequential merge process.

Its three-tier verification system checks story-specific, component-level, and full-repository tests. Failed execution can be retried, escalated to stronger models, or returned to the developer for a decision.

**Bobbin is deliberately kept simple and lightweight.** Git and OpenSpec remain the source of truth, eliminating the need for additional state stores, orchestration services, or infrastructure.

Bobbin automates implementation without taking ownership of architectural decisions away from developers.

## Principles

- **The OpenSpec change is the plan.** Each group in `tasks.md` is one story.
- **Git and checkboxes are the state.** No server, database or ticket store.
- **One worker, one worktree, one story.** Workers edit files. They never commit or merge.
- **Only green work merges.** Tests run for the story, its components and the full repository. Stories merge one at a time.
- **Retry, escalate, then ask.** A failed story gets a new attempt, then a stronger model, then you decide.
- **You own the decisions.** You commit the plan, merge the result and own `bobbin.yaml`.
- **Guards, not a security boundary.** Hooks catch honest mistakes. Know the [limits](docs/design.md#13-guards-and-their-limits).

## Start

Before you install, see what Bobbin reads, writes and runs in [Privacy and safety](docs/privacy-and-safety.md).

### Claude Code

You need Claude Code, Git and Node.js 22.20 or newer. In a terminal:

```text
claude plugin marketplace add https://github.com/bandii/claude-marketplace.git
claude plugin install bobbin@bandii
```

Then open Claude Code in your repository and run `/bobbin:setup`. The [quick start](docs/quick-start.md) shows each step.

### OpenCode

You need [OpenCode](https://opencode.ai) 2.6.7, Git and Node.js 22.20 or newer. In a terminal:

```text
opencode plugin add @bandii/bobbin@latest
```

Then open OpenCode in your repository and run `/bobbin:setup`. It helps you choose the models and shows the permission rules to add. The [quick start](docs/quick-start.md#opencode) shows each step. Your default agent and model stay as they are.

### Commands

The commands are the same in both:

| Type | To |
|---|---|
| `/bobbin:setup` | prepare the repository, once |
| `/bobbin:go "export orders as CSV"` | take a change from idea to archive |
| `/bobbin:run add-csv-export` | build, test and merge the stories of a planned change |
| `/bobbin:report add-csv-export` | see attempts, models, tokens and time |
| `/bobbin:report --all` | see [what fills the context](docs/quick-start.md#what-the-report-tells-you), over all runs |

Between the steps of `/bobbin:go`, Bobbin [compacts the session](docs/quick-start.md#compaction), so one session can carry a whole change; `compact: false` in `bobbin.yaml` switches this off.

### The installer

From a clone you can use the optional [installer](docs/quick-start.md#the-installer-from-a-clone) instead. `--host claude` (the default), `--host opencode` or `--host both` selects the host, `--check` only reports, and running it again installs only what is missing.

## Sample reports

Bobbin builds Bobbin. These are saved reports of real runs, newest first:

| Change | Stories | Passed first time | Conductor + workers | Active time | Output tokens | All tokens |
|---|---|---|---|---|---|---|
| [publishing-info](openspec/changes/archive/2026-12-22-publishing-info/bobbin-report.md) | 2 | 100% | Sonnet + Sonnet | 7 min | 27k | 3.1M |
| [component-fixer](openspec/changes/archive/2026-12-22-component-fixer/bobbin-report.md) | 4 | 75% | Opus + Sonnet | 17 min | 39k | 5.7M |
| [no-follow-up-section](openspec/changes/archive/2026-12-22-no-follow-up-section/bobbin-report.md) | 2 | 100% | Sonnet + Sonnet | 7 min | 17k | 2.9M |
| [epic-land](openspec/changes/archive/2026-12-22-epic-land/bobbin-report.md) | 3 | 100% | Sonnet + Sonnet | 16 min | 62k | 6.0M |
| [ownership-check-scope](openspec/changes/archive/2026-12-22-ownership-check-scope/bobbin-report.md) | 2 | 50% | Opus + Sonnet | 13 min | 48k | 7.0M |
| [full-run-queue](openspec/changes/archive/2026-12-22-full-run-queue/bobbin-report.md) | 5 | 80% | Opus + Sonnet | 19 min | 87k | 14.9M |
| [installer-keeps-newer-openspec](openspec/changes/archive/2026-12-22-installer-keeps-newer-openspec/bobbin-report.md) | 1 | 100% | Opus + Sonnet | 3 min | 16k | 3.0M |
| [lessons-learned](openspec/changes/archive/2026-12-22-lessons-learned/bobbin-report.md) | 9 | 100% | Opus + Sonnet | 21 min | 54k | 9.8M |

More than 90% of all tokens are cache reads. The numbers cover the run, not the writing of the plan. More reports are in the [archive](openspec/changes/archive/).

## Docs

- [Quick start](docs/quick-start.md): from install to the first archived change
- [Design](docs/design.md): how Bobbin works, with diagrams and links to the [specs](openspec/specs/)
- [Example](docs/examples/compound-engineering.md): use skills of another plugin
- [Privacy and safety](docs/privacy-and-safety.md): what Bobbin reads, writes, runs and blocks
- [Working on Bobbin](docs/design.md#15-working-on-bobbin): tests, CI and releases

## Help

- Something does not work: see [Troubleshooting](docs/quick-start.md#troubleshooting).
- Questions and bugs: the [issue page](https://github.com/bandii/bobbin/issues).
- Security problems: see the [security policy](SECURITY.md). Use the "Report a vulnerability" button on the [Security tab](https://github.com/bandii/bobbin/security), not a public issue.

## License

[MIT](LICENSE)
