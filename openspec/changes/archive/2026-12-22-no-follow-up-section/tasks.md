# Tasks

## 1. The story rule forbids other groups
Story: story-rule
Paths: plugin/lib/setup.js, openspec/config.yaml, test/lib/setup.test.js
Acceptance: the story rule in `STORY_RULES` and in `openspec/config.yaml` forbids a `## Workflow follow-up` section and names `design.md`

- [x] 1.1 Add the text of design decision 1 to the end of the first rule, in `STORY_RULES` of `plugin/lib/setup.js` and in `rules.tasks` of `openspec/config.yaml`. Keep the first line of the rule and all comments in the YAML file.

  Verify with a test in `test/lib/setup.test.js`, named `@no-follow-up-section ...`: the first rule contains `## Workflow follow-up` and `design.md`; the snippet loads as YAML and gives the same rules. The existing test that compares `STORY_RULES` with `openspec/config.yaml` still passes; add the tag `@no-follow-up-section` to its name.

## 2. A clear error and its repair
Story: not-a-story
Paths: plugin/lib/validate-stories.js, plugin/skills/planning/SKILL.md, test/lib/validate-stories.test.js, test/packaging/planning-skill.test.js
Acceptance: a group without story lines and checkboxes gives one `not-a-story` error, and the planning step repairs it without losing a line

- [x] 2.1 In `validateStories` of `plugin/lib/validate-stories.js`, add the error `not-a-story` of design decision 2.

  Verify with tests in `test/lib/validate-stories.test.js`, named `@no-follow-up-section ...`: two valid stories plus a follow-up group give only `not-a-story`, and the message names the group and `design.md`; one group with `Paths` and no `Story` plus a follow-up group gives only `not-a-story`; a group with a checkbox but no story lines still gives `missing-paths`; notes above the first `##` group are valid.
- [x] 2.2 In step 5 of `plugin/skills/planning/SKILL.md`, add the repair of design decision 3: for a `not-a-story` group, move its lines unchanged above the first `##` group, remove the heading, never make a story of it, and tell the human that the notes can move to `design.md`.

  Verify with tests named `@no-follow-up-section ...`: in `test/packaging/planning-skill.test.js`, the text names `not-a-story`, the first `##` group and `design.md`; in `test/lib/validate-stories.test.js`, `compareTaskLines` accepts a file whose follow-up bullets moved above the first group and whose heading is gone.
