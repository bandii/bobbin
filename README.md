# Bobbin

**Status: beta (0.1.0).** It works and builds itself, but commands and settings can still change.

## What is Bobbin?

**Bobbin is a lightweight, verification-driven orchestration plugin for [Claude Code](https://code.claude.com/docs/en/setup).**

It turns [OpenSpec](https://openspec.dev/) changes into executable stories, dispatches workers into isolated Git worktrees, and integrates their
results through a controlled, sequential merge process.

Its three-tier verification system checks story-specific, component-level, and full-repository tests. Failed execution can be retried, escalated to stronger models, or returned to the developer for a decision.

**Bobbin is deliberately kept simple and lightweight.** Git and OpenSpec remain the source of truth, eliminating the need for additional state stores, orchestration services, or infrastructure.

Bobbin automates implementation without taking ownership of architectural decisions away from developers.

## Principles

- **The OpenSpec change is the plan.** Each group in `tasks.md` is one story.
- **Git and checkboxes are the state.** No server, database or ticket store.
- **One worker, one worktree, one story.** Workers edit files. They never commit or merge.
- **Only green work merges.** Tests run in three tiers, and stories merge one at a time.
- **Retry, escalate, then ask.** A failed story gets a new attempt, then a stronger model, then you decide.
- **You own the decisions.** You commit the plan, merge the result and own `bobbin.yaml`.
- **Guards, not a security boundary.** Hooks catch honest mistakes. Know the [limits](docs/design.md#13-guards-and-their-limits).

**Before you install:** see what Bobbin reads, writes and runs in [Privacy and safety](docs/privacy-and-safety.md).

## Start

You need Claude Code, Git and Node.js 22.20 or newer. In a terminal:

```text
claude plugin marketplace add bandii/bobbin
claude plugin install bobbin@bobbin
```

Then open Claude Code in your repository and run `/bobbin:setup`. The [quick start](docs/quick-start.md) shows the rest.

### Commands

```text
/bobbin:setup              prepare the repository (once)
/bobbin:go [change|text]   take a change from idea to archive
/bobbin:run <change>       build, verify and merge the stories
/bobbin:report <change>    attempts, models, tokens, time
```

### Example prompts

- `/bobbin:setup` checks your machine and repository, proposes `bobbin.yaml` and asks before each change.
- `/bobbin:go "export orders as CSV"` plans the change, then takes it step by step to the archive.
- `/bobbin:run add-csv-export` builds, tests and merges the stories of a planned change into `bobbin/add-csv-export`.

## Sample reports

Bobbin builds Bobbin. These are saved reports of real runs, with an Opus conductor and Sonnet workers:

| Change | Stories | Passed first time | Active time | Output tokens | All tokens |
|---|---|---|---|---|---|
| [installer-keeps-newer-openspec](openspec/changes/archive/2026-12-22-installer-keeps-newer-openspec/bobbin-report.md) | 1 | 100% | 3 min | 16k | 3.0M |
| [ce-companion](openspec/changes/archive/2026-12-22-ce-companion/bobbin-report.md) | 2 | 100% | 5 min | 12k | 2.4M |
| [epic-test-tags](openspec/changes/archive/2026-12-22-epic-test-tags/bobbin-report.md) | 4 | 100% | 37 min | 73k | 11.7M |
| [full-run-queue](openspec/changes/archive/2026-12-22-full-run-queue/bobbin-report.md) | 5 | 80% | 19 min | 87k | 14.9M |
| [lessons-learned](openspec/changes/archive/2026-12-22-lessons-learned/bobbin-report.md) | 9 | 100% | 21 min | 54k | 9.8M |

About 95% of all tokens are cache reads. The numbers cover the run, not the writing of the plan.

## Docs

- [Quick start](docs/quick-start.md): from install to the first archived change
- [Design](docs/design.md): how Bobbin works, with diagrams and links to the specs
- [Specs](openspec/specs/): the exact requirements
- [Example](docs/examples/compound-engineering.md): use skills of another plugin
- [Privacy and safety](docs/privacy-and-safety.md): what Bobbin reads, writes, runs and blocks

## Help

- Something does not work: see [Troubleshooting](docs/quick-start.md#troubleshooting).
- Questions and bugs: the [issue page](https://github.com/bandii/bobbin/issues).
- Security problems: use the "Report a vulnerability" button on the [Security tab](https://github.com/bandii/bobbin/security), not a public issue.

## Develop

```text
node --test                          run all tests (no npm install needed)
claude --plugin-dir <clone>/plugin   load the plugin from a clone
claude plugin validate plugin        check the plugin
```

`install/install.ps1` (Windows) and `install/install.sh` (macOS, Linux) prepare a machine from a clone. They are optional.

CI runs on every pull request and on `master`. To release, raise `version` in `plugin/.claude-plugin/plugin.json`, merge to `master`, wait for CI to pass, then run `claude plugin tag plugin --push`. This creates a draft release on GitHub; publish it there.

## License

[MIT](LICENSE)
