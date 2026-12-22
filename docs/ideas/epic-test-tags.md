# Idea: epic tags and finer test categories

**Status:** Adopted by the OpenSpec change `epic-test-tags`: tests carry the change tag instead of the story ID, with `{change}` / `{change_safe}` placeholders and a guard on added lines (see design §5.1, §6 and §9). Free categories (option 3) stay the repository's own convention.
**Date:** 2026-12-18
**Related:** story IDs and test tagging ([design §6](../design.md)), `test_tagging` and `{id}` / `{id_safe}` in `bobbin.yaml` ([design §5.1](../design.md)), the zero-test guard and tiers ([design §9](../design.md)), fix stories ([design §11](../design.md)).
**Question to come back to:** Besides the story tag, should tests also carry an epic tag (the change) and other categories, so a smaller, chosen set of tests can be run?

## Why it came up

Every test a story adds carries the story ID (`add-upload.parser`). The tags stay after the change is archived, on purpose: they record which work a test belongs to, and the user can remove them. The finer the tags, the easier it is to run only the tests that matter. That helps Bobbin and test automation engineers alike.

An example:

```
Bug report: uploads over 10 MB fail after the add-upload change
  today:   run the whole Upload component suite, or guess story tags
  with an epic tag: run every test tagged epic=add-upload first (fast, focused),
                    then the component and full tiers as usual
```

## Options, from least to most effort

### 1. Use the prefix that is already there (no Bobbin change)

The story ID starts with the change name, so `add-upload.` already selects the epic for runners that filter by name pattern (Vitest and Jest `-t "@add-upload\."`, Go `-run`). This does not work for exact-match filters such as .NET traits (`story=add-upload.parser`), and the `{id_safe}` form for pytest (`add_upload_parser`) makes the prefix ambiguous (`add_upload_` also matches a change named `add-upload-v2`).

### 2. A second tag for the epic

- A new placeholder, for example `{change}` and `{change_safe}`, usable in `test_tagging` and in steps.
- .NET: `[Trait("story", "add-upload.parser")]` plus `[Trait("epic", "add-upload")]`. Vitest and Jest: `@add-upload.parser @epic:add-upload` in the name. pytest: a marker `@pytest.mark.epic_add_upload`, or both in the name.
- The zero-test guard keeps checking the story tag only, so nothing gets stricter.
- Fix stories could run the epic's tagged tests first, a cheap tier before the component steps.

### 3. Free categories

Tags the repository chooses itself (`area:billing`, `kind:contract`, `slow`), described in `test_tagging` notes for the worker. Bobbin would only pass them through, never check them. This is close to what test frameworks already offer, so Bobbin's part would be guidance, not code.

## Where to draw the line (current view)

- Option 2 fits Bobbin: one more placeholder and tagging instruction, and the change name is something Bobbin already knows.
- Option 3 is mostly the repository's own convention. Bobbin can carry it in notes but should not validate it.
- Removing or renaming tags stays the user's job. Bobbin does not edit tests outside a story.

## Open questions

- Should the epic tag be required (checked by the gate) or only asked for in the worker instructions?
- Which tag form per framework, so that a filter for one epic never matches another (`add-upload` and `add-upload-v2`)?
- Should `bobbin-scan` propose an epic filter step per component, like it proposes the story filter?
- Is there a place to use the epic set automatically (fix stories, a resumed run, a bug fix after archive), or is it only for humans?
