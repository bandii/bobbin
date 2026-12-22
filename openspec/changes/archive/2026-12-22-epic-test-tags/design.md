# Design

## Context

See proposal.md for why. Today:

- `steps.substitute(args, id)` fills `{id}` and `{id_safe}`. `validate-config.js` allows only those two placeholders.
- The zero-test guard (`gate.hasTaggedTest`, used by `gate.js` and `epic-merge.js`) passes when any changed test file *contains* the story ID or its safe form anywhere in the file.
- `epic-prepare.js` writes the `## Test tagging` section of the brief with the story ID filled in.
- `scan.js` proposes story filters with `{id}` / `{id_safe}` (trait `story={id}`, `-t @{id}`, `--test-name-pattern @{id}`, `-k {id_safe}`, `-run {id_safe}`).
- About 470 test names in `test/` start with `@<change>.<key>`. Strings like `@demo.parser` and `@add-upload.parser` inside tests are test data, not tags.

## Goals / Non-Goals

**Goals:**
- One tag per change on every test the change adds or changes, selectable without matching other changes.
- The guard stays per story: each story must add at least one tagged line itself.

**Non-Goals:**
- Free categories (`area:billing`, `slow`). Still the repository's own convention.
- Removing old tags from user repositories. Bobbin never edits tests outside a story.
- Running the epic's tests in a separate tier for fix stories. They keep running `component` steps.

## Decisions

### 1. Replace the story tag, keep the story ID

The change tag replaces the story tag on tests. Story IDs stay in commit trailers, branches, worktrees, result blocks and reports. Alternative: both tags on each test. Rejected: twice the noise, and the story part is what loses meaning after archive.

### 2. Placeholders `{change}` and `{change_safe}`

The change name is the story ID up to the first `.` (a single-story change has no `.`, so it is the whole ID). `{change_safe}` uses the same rule as `{id_safe}`. `{id}` and `{id_safe}` stay valid, so a repository can keep story filters in other steps. `substitute` gets the story ID and derives the change, so callers do not change.

### 3. Tag boundary

A tag counts only when it sits directly after `@`, a quote or `mark.`, and is not followed by a letter, digit, `_`, `-` or `.`. So `add-upload` matches `@add-upload parses`, `"add-upload"` and `mark.add_upload`, but not `@add-upload-v2` or the old form `@add-upload.parser`. The required start matters for one-word change names: for a change called `report`, a line like `@x report the reason` must not count.

Forms per framework, used by the scan and the docs:

| Framework | Tag in the test | Story filter |
|---|---|---|
| node:test, Vitest, Jest | name starts with `@add-upload ` | `--test-name-pattern` / `-t` `@{change}( \|$)` |
| xUnit | `[Trait("epic", "add-upload")]` | `--filter epic={change}` (MTP: `--filter-trait epic={change}`) |
| NUnit, MSTest | `[Category("add-upload")]` / `[TestCategory("add-upload")]` | `--filter TestCategory={change}` |
| pytest | `@pytest.mark.add_upload` | `-m {change_safe}` |
| Go | subtest `t.Run("add-upload", ...)` | `-run '/^{change}$'` |

The filter patterns are regular expressions where the runner reads them that way. Change names hold only lowercase letters, digits and `-`, so they need no escaping.

### 4. The guard checks added lines

A change tag is shared by every story of the change, so "the file contains the tag" would pass when story 2 edits a file story 1 already tagged without adding a test. The guard therefore reads only the lines the story adds:

- Gate (worker not committed yet): `git diff HEAD` of each changed tracked test file. For an untracked file, every line counts as added.
- Merge queue (story committed): `git diff <epic tip> HEAD` of each changed test file.

A shared helper in `git.js` returns the added lines of one file. `hasTaggedTest` takes the change and a function giving added lines instead of the whole file text. The message becomes `no tagged tests for <change> (story <id>): no line added to <globs> carries "<change>" or "<change_safe>"`.

Trade-off: renaming a test so that only the tag moves can still pass. That is fine; the guard catches forgotten tags, not cheating.

### 5. Tests touched by several changes

When a story changes a test that carries another change's tag, the worker adds its own tag next to the old one (`@hooks @epic-test-tags archive gate ...`). The brief says so. The guard is satisfied because the changed line is an added line with the new tag.

### 6. Running this change with the old plugin

The gate and merge queue that run this change come from the installed plugin, not from the epic branch. So during this run the *old* guard applies: each story needs its story ID somewhere in a changed test file.

- Story `core` (code) tags its new tests in the old form `@epic-test-tags.core ...`, as the old brief asks. Story `retag` converts them with all the others.
- Story `retag` adds a packaging test that finds old-form tags. The file holds the comment `// epic_test_tags_retag` (the `{id_safe}` form), which satisfies the old guard, and its test names `@epic-test-tags ...` satisfy the new one. The detector's samples are bare name strings, so the repo-wide check does not flag its own file. No plugin reinstall in the middle of the run.
- `bobbin.yaml` is owned by the human and outside worker paths. The new `test_tagging` note and story filters for this repo are a manual step after the merge (Workflow follow-up in tasks.md). Until then the old `@{id}` filter matches nothing in the retagged tests. node:test then reports success with zero tests, so story steps still pass, and the guard does the real check.

### 7. Retag rules

Only the first argument of `test(`, `it(` and `describe(` is retagged: `'@<change>.<key> rest'` becomes `'@<change> rest'`. Strings used as data inside tests stay unless the test's meaning changes with this change (for example gate tests about the guard). A one-off Node script run by the worker does the rename. The script is not committed.

## Risks / Trade-offs

- [Story steps get slower, because they run every test of the change so far] → accepted by the user. Component and full tiers are unchanged.
- [User repositories that still tag with the story ID fail the guard after upgrading] → called BREAKING in the proposal. The guard message names the expected tag. `docs/quick-start.md` gets a short migration note.
- [pytest markers that are not registered give warnings] → the scan's `test_tagging` note says to register the marker or accept the warning.
- [Go subtest form makes each tagged test one level deeper] → documented in the scan note. A repository may pick another form and write its own filter.

## Manual checks

After the epic is merged and the human has updated `bobbin.yaml`, before the archive:

1. Scratch repo with a `node:test` project, a `bobbin.yaml` using `--test-name-pattern "@{change}( |$)"`, and a two-story change `demo-tags`. Run `claude -p "/bobbin:run demo-tags" --plugin-dir <stable copy of plugin/>`. Confirm: the brief asks for `@demo-tags`, both stories merge, and the test names carry `@demo-tags`.
2. In the same repo, a story whose worker only edits an existing tagged test without adding a tagged line. Confirm the gate blocks with "no tagged tests for demo-tags".
3. Run `/bobbin:setup` in a scratch Vitest repo. Confirm the scan proposes `-t "@{change}( |$)"` and a `test_tagging` note in the new form.
