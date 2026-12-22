# Design

## Context

See proposal.md for the reason. The text comes from `schemas/spec-driven/schema.yaml` of OpenSpec 2.4.2. Bobbin cannot change that file. OpenSpec passes the `tasks` rules of `openspec/config.yaml` to the agent together with that text, so the rule is the place to forbid the section.

`parseStories` already ignores plain lines that stand above the first `##` group. `compareTaskLines` ignores `##` headings but protects every other line.

## Goals / Non-Goals

**Goals:**
- OpenSpec does not write the section when Bobbin's rule is in place.
- A user who still gets the section sees what is wrong and can repair it.

**Non-Goals:**
- Accept the section as valid. One rule stays: each `##` group is a story.
- Change OpenSpec or ship an own schema.
- Update the rule in repositories that already have it.

## Decisions

### 1. Extend the first story rule

Add this text at the end of the first rule, in `STORY_RULES` and in `openspec/config.yaml`:

```text
Write no other `##` groups. Never add a `## Workflow follow-up` section, also when the task
instructions allow one; put such notes in design.md.
```

The first line of the rule does not change, because `checkSetup` uses it to find the rule. A separate rule was rejected: setup would need one more check for one sentence.

### 2. A new error `not-a-story`

`validateStories` reports `not-a-story` for a group with no key, no paths and no tasks. It skips `missing-paths` and `missing-story` for that group. The message is:

```text
Group "## Workflow follow-up" (line 24) is not a story: it has no "Story:" line, no "Paths:" line and no checkboxes. Move its notes to design.md and remove the heading
```

The check for `missing-story` counts only the other groups. So one story without a key plus one follow-up section gives one error, not two. `parseStories` does not change.

A silent skip of the group was considered. It was rejected, because a story whose checkboxes and lines are missing by mistake would vanish from the run without a word.

### 3. The planning step moves the notes up

The planning step may edit only `tasks.md`, and it must keep every line. So it moves the notes above the first `##` group instead of into `design.md`. The human can move them on.

## Risks / Trade-offs

- [The rule is advice to a model, and OpenSpec's own text allows the section] → The rule names the section and the conflict. The validator catches what is left.
- [Repositories with the older rule do not get the new sentence] → Bobbin is not published yet. Add the sentence by hand in your own repositories.

## Manual checks

Use a stable copy of the plugin, loaded with `claude --plugin-dir <copy>`, and a scratch repository after `/bobbin:setup`.

1. Run `claude -p "/openspec-propose add a hello script; after the archive, announce it in the team chat"`. Confirm that `tasks.md` has no `## Workflow follow-up` group and that `design.md` or the summary holds the note.
2. Add a `## Workflow follow-up` group with one bullet to `tasks.md` by hand. Run `/bobbin:run <change>` and accept the fix. Confirm that the bullet stands above the first story and the stories are valid.

Result: both checks were run by the human on 2026-12-22 and passed (reported by the human, not run by Bobbin).
