# Design

## Context

- Commits are made by `plugin/lib/epic-merge.js`:
  - `integrate` runs `git commit -q -m "<change>: <title>" -m "Story: <id>"`;
  - `merge` amends the commit with `--no-edit` to add the ticks;
  - `commitPlan` runs `git commit -q -m "<change>: edit plan"`.
- The conductor runs in the user's session, so Claude Code has already loaded the repository's `CLAUDE.md` files, their imports and `.claude/rules`. Claude Code does not load `AGENTS.md` unless `CLAUDE.md` imports it.
- `git commit` runs the repository's hooks. A `commit-msg` hook that rejects the message makes `integrate` stop at stage `commit`. Today that stage counts as a failed attempt, so a fresh worker rebuilds code that was fine.
- The report and the story state read the `Story: <id>` trailer (`report.js`, `epic-merge.js hasTrailer`).

## Goals / Non-Goals

**Goals:**
- The message follows the rules the repository already gives Claude Code. Bobbin adds no new setting.
- The `Story:` trailer stays exactly as it is now.

**Non-Goals:**
- No parsing of commitlint or other hook configuration. A rejected message is handled by the hook's own output (see the commit-messages spec, "Rejected message").
- No change to the commits the human makes (plan, archive, saved report).
- No change to worker behavior. Workers still never touch git.

## Decisions

1. **The conductor writes the message, the script commits it.** The conductor is a model in the user's session, so it already sees the repository's rules. A script cannot read free-text rules.
   - Alternative: a `commits:` key in `bobbin.yaml`, proposed by `bobbin-scan`. Rejected: it copies a rule that already lives in `CLAUDE.md`, and the two can drift apart.
   - Alternative: the worker writes the message in its result block. Rejected: the conductor sees the result and the diff anyway, and workers then stay out of git entirely.

2. **The message goes in as `--message <text>`, not as a file.** The epic script takes no paths (plugin-packaging). A multi-line message passes as one argument: the Bash tool gives it in a quoted heredoc, the PowerShell tool in a single-quoted here-string. The script rejects a blank message.

3. **The script owns the trailer.** It removes every line that starts with `Story:` from the given message. Then it commits with `git commit -q -m <message> --trailer "Story: <id>"`. The message is one argument array entry, so no shell quoting is involved. `--trailer` puts the trailer into the message's own trailer block, so `Refs: UP-12` stays a trailer.
   - Alternative: a second `-m "Story: <id>"` as today. Rejected: it makes a new paragraph, and git then reads the message's `Refs:` line as body text.

4. **AGENTS.md is read on purpose.** If `AGENTS.md` exists at the repository root and the session did not load it, the conductor reads it once at the start of a run, for its commit rules only. This covers repositories written for other agents. It is the only file the conductor reads for this.

5. **Precedence.** Repository rules win over Conventional Commits. When `CLAUDE.md` and `AGENTS.md` disagree, `CLAUDE.md` wins, because Claude Code loaded it on purpose. Rules that cover only part of the message (for example "add `Refs: <ticket>`") are applied on top of the Conventional Commits form.

6. **Script default is Conventional Commits.** Without `--message`, `integrate` writes `feat(<change>): <title>` (`fix(...)` for a fix story) and `commit-plan` writes `docs(<change>): edit plan`. The default is for direct calls and tests. The conductor always passes a message.

7. **A rejected message is not a failed attempt.** The conductor recognizes a `commit-msg` rejection from the `message` of stage `commit` (the hook's output). Today `lib/git.js` puts only git's stderr into the error, and some hooks (commitlint) print to stdout, so the error must carry both. It rewrites the message once and calls the same step again. The work in the worktree is intact: `integrate` stages again with `git add -A` and commits from the same base.

## Risks / Trade-offs

- [The conductor misreads or ignores a rule] → The repository's `commit-msg` hook, when there is one, rejects the message and the conductor rewrites it. Without a hook, the human sees the messages in the pull request of the epic branch.
- [Messages vary between runs] → Acceptable. The `Story:` trailer, not the subject, is what Bobbin reads back.
- [`--trailer` needs Git 2.32 (June 2021)] → Bobbin needs `git worktree` features of a similar age. The commit fails with git's own error on an older git, which reaches the human through stage `commit`.
- [Quoting a multi-line message on Windows] → The conductor gives the exact form for each tool in the skill. The scratch-repo check in the tasks runs on Windows.
- [Bobbin's own repository switches to Conventional Commits] → Intended. Add a `CLAUDE.md` rule to keep the old form if wanted.

## Migration Plan

No data migration. Existing epic branches keep their old commits. New commits use the new message. The report reads trailers only, so it works on mixed history.

## Manual checks

Run these after `bobbin/commit-messages` is merged and before the archive. Use a stable copy of the plugin, outside the worktrees.

1. Run a two-story change in two scratch repositories with `claude -p "/bobbin:run demo" --plugin-dir <stable copy>`:
   - repo A has no `CLAUDE.md` and no `AGENTS.md`;
   - repo B has a `CLAUDE.md` rule "Start each commit subject with `DEMO-1: `" and a Node `commit-msg` hook that rejects subjects longer than 50 characters.

   Confirm: in A, `git log --format=%s bobbin/demo` shows `<type>(demo): ...` subjects. In B, every subject starts with `DEMO-1: ` and has at most 50 characters. In both, each story commit has one `Story:` trailer, and `/bobbin:report demo` counts both stories as done.
2. Write the findings in `docs/design.md` §18: the messages seen, whether the hook rejected a message, and how the conductor recovered.
