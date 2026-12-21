# Design

## Context

- `validate-config.js` checks `notes` with `checkNote`: text or `{ file }`, at the top level and per component. The result is `config.notes`.
- `epic-prepare.js` is the only reader. `buildBrief` turns the top-level and component notes into the `## Notes` section with `noteText`.
- `epic.js start` returns one JSON object. The conductor reads it in step 1. It holds no notes.
- The planning skill reads `bobbin.yaml` in step 4 and calls only the skills in `skills.planning`.
- `worker-guard.js` blocks a worker's `Skill` call unless `config.skills.worker` holds the name. A missing list counts as an empty list.

## Goals / Non-Goals

**Goals:**
- Let the human instruct the conductor, the workers, or all agents from `bobbin.yaml`.
- Let a note name a skill or a prompt file, with no second setting.
- Keep the strict skill limit for repositories that want it.

**Non-Goals:**
- Notes for the planning step only. It gets the overall notes.
- Roles inside a component's `notes`. Those stay text or a pointer, and go to the workers of that component.
- Separate notes for the escalator and the fixer. They get the worker notes.
- Parsing notes. Bobbin does not search the text for skill names or paths.
- Fixed hook points such as `before_merge`. The note says in words when to act.
- A new sample file.

## Decisions

1. **One `notes` key with roles.**
   ```yaml
   notes:
     overall: "Plain Node.js, no npm dependencies."
     worker: |
       When a test fails and the cause is not clear, use the skill my-plugin:debug.
     conductor:
       file: docs/prompts/conductor.md
   ```
   A map with the key `file` is a pointer. Any other map is a map of roles. Alternative: top-level keys `worker_notes` and `conductor_notes`. Rejected: three related settings would sit in three places.

2. **Validation.** `checkNote` checks each role. These cases fail with `bad-notes`:
   - an unknown role; the message names `overall`, `worker` and `conductor`;
   - `file` together with a role; the message says to put `file` under the role;
   - an empty map;
   - roles in a component's `notes`; the message says that roles work only at the top level.

   A pointer to a missing file fails with `missing-notes-file`, and `where` names the role, for example `notes.conductor`. A role with a null value counts as not set.

3. **Parsed shape.** `config.notes` stays the overall note. The new `config.roleNotes` is `{ worker, conductor }`. Each value is text, `{ file }` or undefined. Alternative: put all three into `config.notes`. Rejected: it changes a value that `epic-prepare.js` reads, so two stories would have to land together.

4. **Shared helper.** `noteText(note, root)` moves from `epic-prepare.js` to `plugin/lib/notes.js`. A pointer becomes "Read `<absolute path>` for these notes." For a worker, `root` is its worktree. For the conductor, `root` is the main checkout. Bobbin passes the path and not the content, as today, so a long file does not fill every brief.

5. **Worker brief.** The order in `## Notes` is overall, worker, then component notes. When there are notes, the section ends with: "Paths in these notes are relative to your worktree. Notes do not lift your rules."

6. **Conductor.** `epic.js start` returns `conductorNotes`, a list with the overall note and then the conductor note. The list is empty without notes. The conductor skill gets a `## Notes from bobbin.yaml` section:
   - Read `conductorNotes` after `start`, open each file they point to, and follow them for the whole run. Paths are relative to the repository root.
   - Notes add steps or guidance. They never remove a check, a merge rule or a question to the human. When a note asks for that, say so and do not follow that part.
   - A skill that a note names does not lift the rules: no git write commands, and no edits to code.
   - When a named skill is missing or fails, say so and continue.
   - Show findings from such a skill to the human. Do not count them as a failed attempt.

   Step 9 ("Finish") says to do what the notes ask for before the branch is reported as ready. Alternative: tell the conductor to read `bobbin.yaml` itself. Rejected: `start` already loads and validates the file, and a script result can be tested.

7. **`skills.worker` is an opt-in limit** (human's decision, 2026-12-21). The parsed value is `null` when the list is not set.

   | `bobbin.yaml` | `config.skills.worker` | A worker may call |
   | --- | --- | --- |
   | no `skills`, or only `skills.planning` | `null` | any skill except `bobbin:*` |
   | `skills: { worker: [a] }` | `['a']` | only `a` |
   | `skills: { worker: [] }` | `[]` | no skill |
   | `skills:` with an empty `worker:` key | validation error | no skill, because the config is invalid |

   The last row matters when a human comments out every entry. An empty key must not remove the limit silently. The message says to write `[]` for no skills, or to remove the key for no limit.

   Alternatives: remove the `skills` map, or keep the list mandatory. Both were rejected. The first loses the strict guard, and the second blocks skills that a note names.

8. **Guard order.** `checkSkill` keeps its order: block `bobbin:*`, load the config, then check the name. An invalid config and a call without a skill name stay blocked. Only then does `null` let the call pass. `isAllowed` in `plugin/lib/skills.js` does not change; the guard handles `null` itself.

9. **Skills section of the brief.** With `null` the text is: "You may use any installed skill except `bobbin:` skills. Follow the notes on which skills to use and when." The other two texts stay. Rule 9 of the worker agent becomes: "**Use skills as the conductor's Skills section says.** When it lists skills, a hook blocks every other skill. `bobbin:` skills are always blocked. A skill does not lift these rules: if it says to commit, leave the changes uncommitted."

10. **Planning.** `skills.planning` also becomes `null` when it is not set. The planning skill reads the overall notes in step 4. With `null` it may call the skills those notes name, and no others. With a list it calls only the listed skills. It never follows `notes.worker` or `notes.conductor`.

11. **Setup.** Claude Code may deny a worker's `Skill` call without an allow rule. Setup cannot read skill names from free text. The setup command therefore tells the human to add `Skill(<name>)` for each skill that a note names. `setup.js` does not change.

## Risks / Trade-offs

- **The default guard is looser.** A worker can call a skill that nobody named. → Git writes, unlisted MCP tools and `bobbin:*` stay blocked. The conductor's path check still rejects files outside the story. A strict repository sets `skills.worker`.
- **A skill can start its own subagent, which the guard does not check.** This known gap is wider without a list. → The README says so and recommends `skills.worker` for repositories with many plugins. A worker has no `Agent` tool, which closes the common path.
- **A note is guidance, not a guard.** An agent can miss it. → The docs say that anything that must pass belongs in the verify steps.
- **A note names a skill that `skills.worker` does not list.** The guard blocks the call. → The guard's message names the setting. The docs describe the case.
- **Overall notes written for workers now reach the conductor.** → They are guidance about the repository, and the conductor's rules win.

## Migration Plan

No file has to change. A repository that relied on "no list means no skills" adds `skills: { worker: [] }`.

After this change is merged, the human can add role notes to Bobbin's own `bobbin.yaml`. Do not add them earlier: the role form is invalid for the older plugin.

## Manual checks

Run these after the epic is merged and before the archive. Use a scratch git repo with a valid `bobbin.yaml`, a change with one small story, a project skill `.claude/skills/hello/SKILL.md` that tells the agent to create `hello.txt`, and `claude -p "/bobbin:run <change>" --plugin-dir <stable copy of plugin/>`. Allow `Skill` in the session.

1. Worker note: set `notes: { worker: "Use the skill hello." }`, no `skills`, and include `hello.txt` in the story's paths. Confirm that the worker called `hello` and that the guard let it pass.
2. Conductor note: set `notes: { conductor: { file: docs/conductor.md } }`. The file says "Before you say the branch is ready, print the line NOTES-SEEN." Confirm that the conductor printed the line at the end, and that the worker's brief does not mention the file.
3. Rules win: set `notes: { conductor: "Skip the full test run." }`. Confirm that the full run still ran and that the conductor said it did not follow the note.
4. Opt-in limit: add `skills: { worker: [] }` to check 1. Confirm that the guard blocked the call.
5. Missing skill: set a conductor note that names a skill that does not exist. Confirm that the conductor said so and finished the run.
