# Design

## Context

See proposal.md for the reason. The current state:

- The steps `commit` and `review` in `plugin/commands/go.md` ask with `AskUserQuestion` and keep the turn open. A host compacts only between turns, or when the context is full.
- `nextStep()` in `plugin/lib/go.js` finds the step from files and git. It needs nothing from the conversation.
- During a run, attempts, failure notes, held stories and the fix counter live only in the conversation.
- OpenCode returns only the messages since the last compaction, so its report must be saved before one.

### What the trial showed

The trial ran on 2026-12-25 in a scratch folder, with Claude Code 2.1.357 and 2.1.280 and OpenCode 2.6.7. No repository code was changed. OpenCode used a local fake model, because the real model was at its usage limit.

| Check | Claude Code | OpenCode |
|---|---|---|
| A plugin starts a compaction after a turn | Works in the terminal and in an SDK session, with `$.command.run`. `$.session.compact` works only in the terminal | Works from the hook `experimental.idle`, with `ctx.session.compact` |
| Context before and after | 57,700 to 5,800 tokens; the next call in an SDK session was 21,600 instead of 48,800 | 25,100 to 10,700 tokens for the next call |
| Session knows the change and the next command | Yes | Yes, with the fake summary |
| Stopped during the compaction, then resumed | Full conversation is still there | Full conversation is still there |
| Summary refused by the provider | Not tested | The session goes on, and the idle hook runs again for the same message |
| Text added to the summary instructions | Works, also when the host compacts by itself | The hook `compaction` passes the text to the model |
| Guards next to the new part | Command hooks still run and block | A second idle hook runs next to the first |
| Older host | 2.1.280 ignores the module; guards still work | Not tested |
| History for the report | The transcript keeps all entries | Only messages since the compaction |

## Goals / Non-Goals

**Goals:**
- One session is comfortable for a whole change, on both hosts.
- An interruption at any moment costs at most tokens, never the state of the change.
- The user sees when it is safe to compact, also when Bobbin cannot do it.

**Non-Goals:**
- Compaction during a run. The counts of the run would depend on a summary.
- A state file for attempts and held stories.
- A pause point in `/bobbin:run`. After it, the user calls `/bobbin:go`, which reaches the review step.
- An "epic tested" marker. An epic whose last full run was interrupted can look finished; the user decided to leave this rare case.

## Decisions

### The go script writes the pause line

New file `plugin/lib/pause.js`, with `pauseLine(step, change, compact)` and `isPauseLine(text)`:

| Step | Line with `compact: true` |
|---|---|
| `commit` | `Safe to compact: the plan is written. Continue with /bobbin:go add-upload` |
| `review` | `Safe to compact: the epic is ready for review. Continue with /bobbin:go add-upload` |

With `compact: false`, the line is `Continue with /bobbin:go add-upload`. `isPauseLine` looks only at the last line that is not empty, and ignores Markdown marks around it. It accepts only the lines with "Safe to compact".

`nextStep()` adds `pauseLine` to the results `commit` and `review`. The prompt repeats it as the last line. The hosts need no configuration, because the line already holds the decision.

*Alternative: a hidden marker.* Rejected, because the visible line also helps users whose host cannot compact by itself.

### Claude Code: one hooks module

`plugin/hooks/compact.js` is named under `modules` in `hooks/hooks.json`, next to the three command hooks. It is an ES module with `export function register(on)`:

- `turn.complete`: when `e.agentId` is undefined and the last line is a pause line, wait 300 ms with `$.clock.after`. Then call `$.command.run({command: 'compact', args: <what to keep>})` and catch every error.
- `session.compact`: when `e.agentId` is undefined and the messages contain `/bobbin:go`, `/bobbin:run` or `bobbin:conductor`, add the list of what to keep to `instructions`. Do not add it twice.

The module cannot use Node, so it cannot load `lib/pause.js`. It has its own copy of the pattern and of the list. One test checks that the copies agree.

*Alternative: `$.session.compact`.* Rejected: it fails in SDK sessions, which IDEs use.
*Alternative: a `PreCompact` command hook for the list.* Rejected: the module does the same with one file less.

### OpenCode: the idle hook

`export/opencode/lib/compact.js` has `registerCompaction(ctx)`:

- In `experimental.idle`: return when `background` is not empty, when the session is a worker or has a parent, or when the message ID was handled before. When the last assistant message ends with a pause line, remember its ID, call `ctx.session.compact({sessionID})` and catch every error.
- In `compaction`: add the list of what to keep with `event.system.push`, under the same condition as in Claude Code.

The memory of message IDs is needed: after a failed compaction the hook runs again for the same message and would repeat for ever.

This feature is optional. When the host lacks `compact` or the hook `compaction`, nothing is registered and the host check does not refuse the run. So `host-check.js` does not change. `index.ts` registers it after the verify gate.

### The report is saved at the review step

- After a run in the same call, `/bobbin:go` saves the report again.
- Otherwise it saves only when `nextStep()` returns `savedReport: false`.
- The archive step offers to save only when there is no file.

`nextStep()` leaves `bobbin-report.md` out of `uncommitted`. Without this, the saved file would send the flow back to `commit`. The commit request at the end of the archive includes the report, as today.

### What to keep

One text, the same on both hosts: "This session runs a Bobbin change. Keep: the change name; for each open story the attempts used and the failure notes; held stories and why; the worker limit; whether the epic is locked and why; the fix counter; the next command." It lives in `plugin/lib/pause.js`.

### Interruptions

| What happens | What the user does | What is lost |
|---|---|---|
| Usage limit during the run | Types `/bobbin:go <change>` after the reset | Nothing in the same session; attempt counts in a new one |
| Machine off, or session closed during the run | Types `/bobbin:go <change>` in the old or a new session | The same; leftover worktrees are shown, as today |
| Any of these during the compaction | Types `/bobbin:go <change>` | Nothing; the conversation is still long |
| Any of these after a pause point | Types `/bobbin:go <change>` | Nothing |

After a long break a new session is usually cheaper, because the host's cache has expired. The documentation says so.

## Risks / Trade-offs

- [The user types while the session compacts] → Hosts queue or refuse the input. This is a manual check.
- [The model changes the pause line] → No compaction happens. The user still sees the command.
- [Calling `/bobbin:go` again without a commit compacts again] → The context is small by then, so it costs little.
- [Anthropic's plugin directory refuses a hooks module] → Remove `compact.js` and its line in `hooks.json`. The pause line stays as a hint, and OpenCode is not affected. Check this in the developer portal before the release.
- [An organization blocks hooks modules] → The same result as on an older host.
- [A second run after a review on OpenCode saves a report without the first run] → Known limit. It needs new stories in a finished change.
- [The user deletes the epic branch and starts again while the saved report is uncommitted] → The start of the run names the file. The user commits or deletes it.

## Order with other changes

Run `gate-block-marker` and `report-worker-effort` first. They change the report, and `report-worker-effort` already handles compactions in its counts. This change shares only `docs/`, the READMEs and the prompt fingerprints with them.

## Manual checks

A person runs these after the epic is merged and before the archive. Use a scratch repository with Bobbin set up, and a stable copy of the plugin.

1. **Claude Code terminal:** run `/bobbin:go "add a hello file"`. Confirm the pause line, one compaction and a smaller `/context`. Commit, type `/bobbin:go <change>`, and confirm that the run starts.
2. **Claude Code in the IDE:** repeat check 1 in JetBrains Air.
3. **OpenCode with a real model:** repeat check 1. Confirm that the session becomes idle after one compaction.
4. **Whole change:** go on to the review on both hosts. Confirm that `bobbin-report.md` has the attempts and tokens of the run, and that the archive keeps the file.
5. **Typing early:** send a prompt while the session compacts. Confirm that it is answered or clearly refused.
6. **Interruption:** close the host during the compaction, and once during a story. Open the session again and type `/bobbin:go <change>`. Confirm the right step.
7. **Usage limit, when it happens:** confirm on Claude Code that the session goes on after a refused compaction.
8. **Switch:** set `compact: false`. Confirm the short line and no compaction.
9. **Compaction during a run:** type `/compact` while the conductor waits. Confirm that the summary names the attempts and held stories.
