# Idea: lessons learned about the target repository

**Status:** Built by the change `lessons-learned`

## What changed from this idea

The change `lessons-learned` built a smaller version. The text below is the original idea and is kept for the history.

- No review agent: the conductor drafts the lessons.
- Park first: every line goes to a parked file before the human is asked, so a session that ends loses nothing.
- The parked file is `.bobbin/lessons/<change>.md` in the main checkout.
- Any run with friction gets lessons, not only a successful one. Held and skipped stories count.
- Soft archive: parked lines never block the cleanup or the archive.

**Date:** 2026-12-20
**Related:** the end of a run (conductor step 9, [design §8](../design.md)), failure and dialogue ([design §12](../design.md)), the report script ([design §14](../design.md)), the planning step ([design §6](../design.md)), the `tasks` rule that setup adds to `openspec/config.yaml` ([design §4](../design.md)), the memsearch companion ([design §4](../design.md)).
**Question to come back to:** Should Bobbin write a short memo of what went wrong in a run, and read it when the next change is planned, so the same mistake does not cost another round?

## Why it came up

Bobbin forgets a repository's traps between changes. The same mistake can cost a failed attempt, an escalation or a question to the human on every change. The memsearch companion keeps memory across sessions, but it records everything. Nothing reads it at the moment it would help, which is while the plan is written.

An example of a mistake that repeats:

```
Change add-upload, story parser
  attempt 1 (haiku): verify-gate blocks 3 times, "Cannot find module test/"
  attempt 2 (sonnet): passes. The fix was the story step glob test/*.test.js, not test/
Change add-export, story writer, a week later
  the plan again names "node --test test/" in the tasks, same failure, same escalation
```

A memo line such as "Node 24: `node --test` needs file globs (`test/*.test.js`), not a folder" in the plan's reading list would have avoided the second failure.

## The idea in short

1. **Review at the end of a run.** After the last tier 3 run passes and every story is merged (conductor step 9), the conductor starts a short review agent.
2. **The agent looks for mistakes.** It reads what went wrong: failed attempts, verify-gate blocks, escalations, fix stories, and the human's interventions (answers to questions, notes on a retry, story edits or splits). It may call `report.js <change>` for the numbers.
3. **It updates one memo.** It writes `openspec/lessons.md` and keeps the file short.
4. **Planning reads the memo.** OpenSpec's propose step and Bobbin's planning step read `openspec/lessons.md` before they write `design.md`, `tasks.md` or the stories.

## Where the memo lives

`openspec/lessons.md`, one file per repository, committed.

- It is shared with the team and other machines, and it shows up in reviews.
- It stays out of `.bobbin/`, which remains scratch data that can be deleted.
- It sits next to the specs that the planning step already reads.

## What the memo looks like

One line per lesson, grouped by topic, at most about 30 lines. Each line says what to do and where the lesson came from.

```markdown
# Lessons learned (written by Bobbin, edit freely)

## Tests
- Node 24: `node --test` needs file globs (`test/*.test.js`), not a folder. (add-upload, 2026-12-18)
- The `api` e2e tests need `PORT=0`; a fixed port collides with the full run. (add-export, 2026-12-20)

## Planning
- Stories that touch `src/db/schema.ts` and `src/db/migrations/**` must be one story. (add-upload, 2026-12-18)
- The human splits UI stories larger than one page; plan them per page. (add-export, 2026-12-20)
```

**Rules for the agent:**
- Write only lessons about this repository, not general advice. "Write good tests" is not a lesson.
- Write a lesson only when it would have saved an attempt, an escalation, a fix story or a question.
- Merge a new lesson into an existing line when they say the same thing. Update the date.
- Remove a lesson that the run proved wrong or that no longer applies, for example after a tool upgrade.
- When the memo is full, drop the oldest lesson that has not come back.
- A clean run (every story passed on its first attempt, no questions) changes nothing.

## The review agent

A new subagent, for example `bobbin-reviewer`, on a small model.

- **Input from the conductor:** the change name, the failure notes and the human's answers it kept in the conversation (§12). The conductor already holds them, and the agent cannot read the session.
- **Its own reads:** `report.js <change>`, the change's `tasks.md`, the git log of the epic branch, and the worker transcripts when it needs the details of a failure.
- **Its only write:** `openspec/lessons.md`.
- **Result block:** like the worker, it ends with a short block, for example `RESULT: updated | unchanged` and a one-line reason.

The conductor then shows the memo diff to the human with the "ready for review" message.

## How planning finds the memo

- **OpenSpec propose.** Setup already adds a `tasks` rule to `openspec/config.yaml`. It would add one more rule, for `design` and `tasks`: "If `openspec/lessons.md` exists, read it and apply the lessons that touch this change." OpenSpec passes this rule to its own skills, so Bobbin does not change them.
- **Bobbin planning.** Step 4 of the planning skill ("Read") adds `openspec/lessons.md` to its reading list.

## Options for committing the memo

1. **The human commits it.** The agent writes `openspec/lessons.md` in the main checkout, like `bobbin-report.md`. Simple, but the memo then waits outside the epic branch and its pull request.
2. **The conductor commits it on the epic branch.** The memo travels with the pull request and is reviewed with the code. This needs one more `epic.js` subcommand, for example `commit-lessons <change>`, because the conductor runs no git write command itself.

Option 2 fits the "review the PR" step better. Option 1 needs no new script code.

## Where to draw the line (current view)

- One file, one agent, one moment (the end of a successful run). No database, no index and no search. This keeps Bobbin minimal.
- No dependency on memsearch. The memo works without it, and memsearch keeps its broader role.
- Lessons are advice for the planner, not rules. They are not checked by a hook or a script.

## Open questions

- Should a run that ends with held or skipped stories also get a review? These runs hold the most lessons. The user asked for "after the last successful test", so the first version would skip them.
- Should the worker brief also get the lessons that touch its story's paths, or only the planner?
- How does the agent tell a lesson about the repository from a lesson about Bobbin itself? The second kind belongs in a Bobbin issue, not in the memo.
- What is the size limit, in lines or in words, and does a script check it?
- Should headless runs (`claude -p`) run the review, or leave it for the next session?
- How does `/bobbin:report` show the review agent's tokens: as part of the run, or apart?
- Could a wrong lesson do harm, for example a lesson that tells the planner to merge stories that should stay apart? The human sees each memo diff, which is the guard.
