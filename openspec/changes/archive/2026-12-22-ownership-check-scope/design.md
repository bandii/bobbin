# Design

## Context

See proposal.md for the problem. The current code:

- `validateConfig(data, {trackedFiles})` in `plugin/lib/validate-config.js` adds the error `unowned-file` when `trackedFiles` is an array and a file matches no component's `paths`. `trackedFiles: null` skips the check.
- `checkConfig(repoRoot)` always runs `git ls-files` and passes the list. Its callers are `setup.js`, `epic-start.js`, `lessons.js` and `checkChange` in `validate-stories.js`. `checkChange` is called by `go.js` and the stories script.
- The gate already skips the check (`gate.js` passes `trackedFiles: null`).
- `scan.js validate` calls `validateConfig` with its own file list.
- `go.js` row 2 turns every `checkChange` error into the step `stories`, config errors included.

These checks stop a story from changing an unowned file, and they stay:

- At planning, `validateStories` fails a story path that lies in no component (`path-outside-components`).
- At merge, `epic-merge.js` fails files outside the story's `Paths`.
- A fix story's allowed paths are the component paths (`epic-prepare.js`).

## Goals / Non-Goals

**Goals:**
- An unowned tracked file never blocks `/bobbin:go`, `/bobbin:run` or the archive.
- Setup and the scan still tell the human about unowned files.
- `/bobbin:go` names a config error as a config error.

**Non-Goals:**
- A `docs:` list or other new config key for files without tests. This can come later.
- Any change to the story path check or the merge path check.
- Any change to this repository's `bobbin.yaml`.

## Decisions

**Ownership becomes an opt-in warning.** `validateConfig` keeps its `trackedFiles` option. When the option is an array, it adds the warning `unowned-file` instead of an error. The message says: "N tracked file(s) belong to no component; stories cannot change them. Add them to a component's paths if a story must change them:", followed by the list (at most 20, plus a count). `checkConfig(repoRoot, {ownership: true})` lists the tracked files. Without the option it passes `trackedFiles: null` and does not run `git ls-files`.

- Only `setup.js` passes `ownership: true`. `scan.js validate` already passes its own list, so it gets the warning and exits 0.
- Alternative: keep the error and run it only on files that the change touches. Rejected, because the story path check and the merge path check already cover those files.
- Alternative: remove the check completely. Rejected, because the human then has no hint about a file that a later story cannot change.

**`go.js` checks the config before the stories.** Row 2 is split into two rows:

1. `checkConfig(repo)` fails: step `config` with `errors`.
2. `checkChange` fails: step `stories` with `errors`.

`checkChange` loads the config again. This costs one more file read and no `git ls-files`, so the rows stay simple. In `go.md`, `config` shows the errors, says to fix `bobbin.yaml` or to run `/bobbin:setup`, and ends the call. It does not call the planning skill.

**The lessons hint keeps its trigger and changes its text.** `lessons.owned()` is unchanged. The conductor skill and `go.md` say "stories cannot change `openspec/lessons.md` and setup warns about it" instead of "a committed `openspec/lessons.md` would stop the next run".

## Risks / Trade-offs

- [A new folder of code without a component goes unnoticed until a story needs it] → Planning fails that story with `path-outside-components`, which names the path. Setup also shows the warning.
- [Old configs written to satisfy the error keep a `repo` component that is not needed] → It does no harm. Nothing changes for them.
- [A tool outside this repo relied on `unowned-file` as an error] → No such caller exists in this repo. The code stays the same, so a reader of `warnings` still finds it.

## Manual checks

Run these after the epic is merged and before the archive. Use a stable copy of the plugin, not a worktree.

1. Scratch repo: run `git init`, add `README.md`, `src/a.js`, `assets/logo.png`, and a `bobbin.yaml` with only `app: {paths: ["src/**", "*"], tests: none}`. Commit all.
2. Run `claude -p "/bobbin:setup" --plugin-dir <stable copy>`. Confirm that the output warns about `assets/logo.png` and says that stories cannot change it.
3. Change one step `cmd` in `bobbin.yaml` to a string. Add an active change with valid stories. Run `claude -p "/bobbin:go <change>" --plugin-dir <stable copy>`. Confirm that it shows step `config` and the error, does not start the planning skill, and ends.
