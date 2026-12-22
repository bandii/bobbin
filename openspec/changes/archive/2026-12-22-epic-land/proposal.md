# Proposal

## Why

The conductor steps through the merge queue by hand. After a worker returns, it makes about six calls: integrate, start tier 2, read tier 2, merge, start tier 3, read tier 3. Each call re-reads the whole session context, about 85k tokens in this repository. A fixed sequence of script steps does not need a model to step through it.

## What Changes

- Add `tier.js land <story-id> --change <change> --message <text>`. One background call runs integrate, tier 2, merge and tier 3. It stops at the first problem and returns one result with the stage.
- The conductor uses `land` after a worker returns `done`, for fix stories, and for a leftover story that the human chooses to integrate on resume. It reads one result instead of stepping through four calls.
- `land` keeps one time limit for the whole call. It starts tier 3 only when enough time is left. Otherwise it ends after the merge and the conductor starts `tier.js full`, as it does today.
- Tier results get the run time in milliseconds (`ms`), so the report can time checks inside a `land` call.
- `/bobbin:report` reads `land` calls: the check times, flaky reruns and exit codes inside them.
- `epic.js integrate`, `epic.js merge` and `tier.js component` stay. `tier.js full` stays for resume, for a waiting lock and for a fix story's next full run.

Expected effect: about 5 fewer conductor steps per story. In the 1-story run of `installer-keeps-newer-openspec` this is about 15% of all tokens.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `epic-execution`: the merge queue runs as one `land` call.
- `verification-tiers`: the time limit of a `land` call and when it runs tier 3.
- `plugin-packaging`: the tier script also lands a story.
- `run-report`: check times and flaky reruns come also from `land` results.

## Impact

- New `plugin/lib/epic-land.js`. Changed `plugin/scripts/tier.js` and `plugin/lib/tiers.js`.
- `plugin/skills/conductor/SKILL.md`: steps 2, 4 and 6 call `land`.
- `plugin/lib/transcripts.js`: reads `land` calls and their nested tier results.
- `docs/design.md` §2, §7 and §8 name the calls. This file belongs to no component in `bobbin.yaml`, so no story can change it. The human updates it.
