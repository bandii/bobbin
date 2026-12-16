# Idea: a guided start from source to run

**Status:** Parked idea, not designed or specified. Revisit after the core works and Bobbin has been used on Bobbin.
**Date:** 2026-12-16
**Related:** [Ingesting work from external trackers](external-trackers.md), which would be step 1 of this guide.

## Idea

One entry point that walks the user from "where is the work?" to a change that is ready for `/bobbin:run`. It asks where the tasks come from, shapes them into an OpenSpec change, lets the user check them, and hands over to the run.

## Shape

A **skill in the main session**, for example `/bobbin:new`, not a subagent. A subagent cannot ask the user anything, and this guide is mostly questions. A skill can ask, and it can call other skills one after another.

```
/bobbin:new
  1. Where is the work?   text | file | Jira/Confluence (through a connector, if authorized)
  2. Shape it (optional)  a brainstorm or planning skill, e.g. Compound Engineering's, if installed
  3. /openspec-propose    with the source; the setup rule makes it write stories in tasks.md
  4. Validate stories     the same validator /bobbin:run uses
  5. User reviews         git diff, commit
  6. Hand off             "start /bobbin:run <change> in a fresh session"
```

## Why it could help

- One place to start, instead of knowing which OpenSpec or other skill comes next.
- A natural home for importing work from external trackers (step 1).
- Changes arrive at the run already valid and committed.

## Risks and rules if built

- **Optional companions only.** OpenSpec is required; everything else, such as Compound Engineering or an Atlassian connector, must be optional. Skill names in other plugins change between versions, so the guide offers "a brainstorm skill, if one is available" rather than calling a fixed name.
- **Hand off, do not run inline.** Fetching a PRD, brainstorming and proposing fill the session's context. The conductor needs that room for a long run, so the guide ends by suggesting `/bobbin:run` in a fresh session.
- **Stay thin and Bobbin-specific.** Claude already chains these steps when asked in plain words, and other plugins have their own end-to-end flows. The guide earns its place only with what is specific to Bobbin: the story format, validation, the commit and the hand-off.
- **Scope.** It would be a fourth command. It should wait until the core (run, gates, report) works and real use shows which steps users repeat.

## Open questions

- Is a guide needed at all, or is a short section in the quick start ("ask Claude to propose from X, then run") enough?
- Which sources does step 1 support first: pasted text and files only, or a tracker through a connector?
- Should step 2 be skipped by default for small changes, so a one-story fix stays one question long?
