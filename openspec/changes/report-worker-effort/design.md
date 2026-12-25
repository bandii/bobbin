# Design

## Context

See proposal.md for the reason. The current state:

- `findRuns()` in `plugin/lib/transcripts.js` and `readRuns()` in `export/opencode/lib/session-report.js` build the same records: conductor sessions with their workers. `compute()` in `report.js` and `render()` in `report-markdown.js` serve both hosts.
- Both readers need a change name. No function reads all runs.
- The records hold no tool calls, and only the sum and the minimum of the contexts.
- `tokenRows()` in `report-markdown.js` adds a `total` row whenever there is one model or more.

Measured in this repository, over about 110 workers and 26 conductor sessions:

| Role | Item | Used | Tokens each | Share |
|---|---|---|---|---|
| worker | starting context | 109 | 30,000 | 44% |
| worker | read | 787 | 1,500 | 19% |
| worker | search | 461 | 480 | 4% |
| worker | design.md of the change | 70 | 2,400 | 2.6% |
| worker | docs/design.md | 47 | 2,000 | 1.4% |
| conductor | starting context | 26 | 42,000 | 39% |
| conductor | Bobbin scripts | 641 | 300 | 5% |
| conductor | OpenSpec commands | 192 | 1,100 | 5% |

`docs/design.md` looks important by its 47 reads, but its share is 1.4%. This is why the share decides which rows appear. The edits had a share of 0.2% and 46 failures, so failures are a second reason to show a row.

## Goals / Non-Goals

**Goals:**
- One short table in which each row can lead to an action of the user.
- One calculation and one layout for both hosts.

**Non-Goals:**
- Advice in the report. The quick start explains the actions.
- The parts of the starting context. The transcripts do not hold them.
- The size of what the model writes, such as the text of an edit. The table counts tool results.
- Files read through the shell, such as with `cat`.
- A judgment whether a file was useful.
- Token totals and times over all runs.
- The conductor before, during and after the workers. That belongs to a later change about compaction.

## Decisions

**Neutral records.** Each reader adds this to a worker or session record:

- `contexts`: the context of each model call, in order.
- `resets`: the indexes in `contexts` at which a compaction happened.
- `results`: a list of `{tool, path, chars, at, failed}`. `at` is the number of model calls before the result.

| | Claude Code | OpenCode |
|---|---|---|
| `read` | `Read` | `read` |
| `search` | `Grep`, `Glob` | `grep`, `glob` |
| `edit` | `Edit` | `edit`, `patch` |
| `write` | `Write` | `write` |
| `shell: <program>` | `Bash`, `PowerShell` | `shell` |
| `start worker` | `Agent` | `subagent` |
| `question` | `AskUserQuestion` | `question` |
| Path | `file_path` | `path` |
| Failed | The `tool_result` has `is_error` | The state of the tool is `error` |
| Compaction | An entry of the subtype `compact_boundary` | A message of the type `compaction` |

The tool names and fields of OpenCode come from its documentation. The manual check confirms them. A call counts once per call ID, because Claude Code can store a response as several lines.

**Share.** For a result with `n` characters: `n / 4 × calls that carried it`. These are the calls from `at` to the next reset or the end. The share is that sum divided by the sum of `contexts` of the role. Four characters per token is a rough rule for both hosts, so the report calls the sizes estimates. The starting context and the sums are exact.

- Alternative: only the size of the result. Rejected: a file that is read early costs more than one that is read last.

**Program of a shell command.** Skip a leading `cd <folder> &&` and variable assignments. Take the file name of the first word, without `.exe`, `.cmd` or `.ps1`. A command that names one of Bobbin's own scripts in a folder with `bobbin` in its path counts as `Bobbin scripts`. The arguments never reach the report, because they can hold secrets.

**Limits.** `MIN_SHARE = 1` percent, `MIN_FAILED = 3` and `TOP = 5`, as constants in `plugin/lib/context-use.js`. Equal rows are sorted by name, so the report is stable.

**Paths.** A path is made relative to the main checkout. The prefix `.bobbin/worktrees/<id>/` or `.bobbin/epics/<change>/` is then removed. `openspec/changes/<change>/<file>` and the same file in `archive/` become `<file> of the change`. A relative path of OpenCode is resolved against the directory of its session first. On Windows the comparison ignores letter case.

**One pure module.** `plugin/lib/context-use.js` exports `contextUse({main, conductors, workers})`. It returns plain rows.

**Which sessions count.** A change report uses the same sessions as its token tables: whole conductor sessions, and the workers of the change. So the numbers fit together, also when the session did other work.

**All runs.** `findAllRuns(dir)` in `transcripts.js` takes every session with a subagent of the type `bobbin:bobbin-worker`. The change of a worker is the part of its story ID before the first dot. The OpenCode reader takes the parents of the worker sessions, so it reads the messages of no other session.

- Alternative: run `findRuns` for each known change. Rejected: it reads all files once per change, and it misses changes whose folder is gone.

**Rendering.** The table stands after "Context per step":

```markdown
## What fills the context

| Role | Item | Used | Failed | Tokens each | Share of context |
| --- | --- | --- | --- | --- | --- |
| worker | starting context | 14 | - | 30,081 | 44% |
| worker | read | 96 | 0 | 1,521 | 19% |
| worker | docs/design.md | 9 | 4 | 2,025 | 1.4% |
| conductor | starting context | 1 | - | 42,395 | 39% |

File rows are part of the row `read`. The sizes of tools and files are estimates. No tool or file of the conductor stands out.
```

`render()` leaves out the section when the report object has no `contextUse`, so the OpenCode tests stay green until the story `opencode`.

**Total rows.** `tokenRows()` adds the `total` row only when there are two or more models.

**Command line.** `--all` is an option of the same command and script. The OpenCode tool gets a Boolean `all`, and `change` is no longer required. A call needs exactly one of them.

**Actions for the user.** `docs/quick-start.md` gets a section "What the report tells you" with this table:

| You see | You can |
|---|---|
| A large starting context | Turn off plugins and MCP servers that the project does not need. Shorten `CLAUDE.md` or `AGENTS.md` |
| A project file with a large share | Split it, or put its key facts into the `notes` of the component |
| `design.md of the change` with a large share | Write shorter designs, or smaller changes |
| `search` with a large share | Say in the `notes` where things are |
| Your test program with a large share | Use a reporter that prints only failures |
| Many failures on one file | Split or simplify the file |
| Only the starting context | Nothing else is worth your time |

## Risks / Trade-offs

- [A saved report is committed, and it shows file paths and program names] → Only paths inside the repository and no arguments. The privacy page names both.
- [The limits are guesses] → The spec names them, so a new limit needs a spec change.
- [Shares do not add up to 100%] → The text of the model and its edits are not in the table, and file rows are part of `read`. The line under the table says the second.
- [Tokens are not money: most of them are cache reads] → The quick start says so.
- [A small change has few rows] → `--all` gives the larger sample.
- [Claude Code deletes old sessions, and OpenCode returns nothing from before a compaction] → The view names its dates, and the report names compacted sessions.

## Manual checks

Run these after the epic is merged and before the archive. Use a stable copy of the plugin, not a worktree.

1. In this repository, run `claude -p "/bobbin:report --all" --plugin-dir <stable copy>`. Confirm that the starting context of the workers is the largest row, and that no path starts with a drive letter or holds a user name.
2. In a repository with OpenCode runs, run `/bobbin:report --all` with the packed package. Compare the uses of `read`, `edit` and one file with the session in OpenCode.
3. Confirm on both hosts that a saved report of a run with one model has no `total` row for the workers.
