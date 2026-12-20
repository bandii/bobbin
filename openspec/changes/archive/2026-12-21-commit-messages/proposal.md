# Proposal

## Why

Bobbin's commit messages are fixed in `epic-merge.js` (`add-upload: Parser`, `add-upload: edit plan`). They ignore the target repository's commit rules, even when its `CLAUDE.md` states them. In a repository with a `commit-msg` hook (for example commitlint), every story then fails at stage `commit`, and the cause is not obvious.

## What Changes

- The conductor writes each commit message. It follows the commit rules of the target repository: the instructions that Claude Code loads into the session (`CLAUDE.md` files and their imports, `.claude/rules`), and `AGENTS.md` at the repository root.
- When the repository states no commit rules, the conductor writes a Conventional Commits message: `<type>(<change>): <summary>`. For example: `feat(add-upload): parse upload headers`, or `fix(add-upload): repair the full run` for a fix story.
- `epic.js integrate` and `epic.js commit-plan` take the message as `--message <text>`. The script still adds the `Story: <id>` trailer to story commits, so the report keeps working.
- Without `--message`, the script uses a Conventional Commits default, so the script never writes the old `<change>: <title>` form again.
- When a `commit-msg` hook rejects the message, the conductor rewrites the message and tries again. This does not count as a failed attempt. After a second rejection, it asks the human.

## Capabilities

### New Capabilities

- `commit-messages`: how Bobbin chooses the text of the commits it makes: the repository's rules first, Conventional Commits otherwise, the `Story:` trailer, and what happens when a hook rejects a message.

### Modified Capabilities

- `plugin-packaging`: the epic script takes a commit message as well as change and story IDs.

## Impact

- Code: `plugin/scripts/epic.js`, `plugin/lib/epic-merge.js`, `plugin/skills/conductor/SKILL.md`.
- Tests: `test/lib/epic-merge.test.js`, `test/packaging/epic.test.js`, `test/packaging/conductor.test.js`.
- Docs: `docs/design.md` §10 (merge queue), which documents the commit message.
- Git: the trailer is added with `git commit --trailer`, which needs Git 2.32 or later.
- Bobbin's own repository has no `CLAUDE.md`. Its future runs therefore use Conventional Commits, not the current `<change>: <title>` form.
- Not affected: commits the human makes (the plan, the archive, the saved report). Bobbin only asks for those.
