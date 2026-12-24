# Design

## Context

See proposal.md for the reason. `setup.js check` reports the version of `openspec`, but not how it was installed. OpenSpec reports this itself: `openspec version` prints the method after the version, for example `OpenSpec 2.4.2 (npm, global)`. In the code of 2.4.2, the standalone CLI has the scope `standalone`, and `openspec install <version>` replaces a standalone CLI in its place. Both were read in the code, not run with a standalone CLI.

## Goals / Non-Goals

**Goals:**
- Correct the text with the smallest change.

**Non-Goals:**
- Install the standalone CLI, Git or Node.js.
- Change `setup.js`, or the questions for a missing or newer `openspec`.

## Decisions

### 1. The command text asks OpenSpec, only when it matters

In state `other-version`, `setup.md` runs `openspec version`. When the output contains `standalone`, setup adds the update command and the warning. Any other output, or an error, keeps today's behavior. This is an exception to "Do not run any other check yourself", and the text says so.

New fields in `setup.js` were rejected. Only this one case needs the method.

### 2. Section 1 stops only for Git and Node.js

`machineReady` stays as it is. The text checks the `git` and `node` items instead.

## Risks / Trade-offs

- [An older standalone CLI may not report its method] → Setup shows only the npm command, as today.

## Manual checks

Use a stable copy of the plugin outside this repository, and a scratch repository. Start Claude Code with `--plugin-dir <copy>`.

1. Without OpenSpec, run `/bobbin:setup`. Confirm that it offers the npm command.
2. With a standalone CLI older than the tested version, run `/bobbin:setup`. Confirm the update command, the warning and the question. Run the update command and confirm that setup then reports `openspec` as ready.
