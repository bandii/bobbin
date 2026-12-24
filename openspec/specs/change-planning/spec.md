# change-planning Specification

## Purpose

Defines how the stories of a Bobbin run live inside the OpenSpec change itself: each `##` group of the change's `tasks.md` is one story. OpenSpec's own skills write those groups (guided by a rule from setup); when they are missing or invalid, `/bobbin:run` offers to fix them with its planning step, the human reviews the edit with `git diff`, and no separate plan file or plan command exists.

## Requirements

### Requirement: Story format in tasks.md
Each `##` group of a change's `tasks.md` SHALL be one story. Directly under the group heading, a story SHALL have a `Story: <key>` line and a `Paths: <glob>, <glob>` line, and MAY have a `Depends: <key>, <key>` line and an `Acceptance: <text>` line. The group's checkbox lines are the story's work. The key SHALL use lowercase letters, digits and hyphens and be unique within the change. The story ID SHALL be `<change>.<key>`. When `tasks.md` has exactly one group, the `Story` line MAY be left out; the story ID is then the change name.

#### Scenario: Valid story
- **WHEN** change `add-upload` has a group `## 2. Parser` with `Story: parser` and `Paths: src/Upload/**`
- **THEN** the group is story `add-upload.parser` with those allowed paths, and its tests are tagged with `add-upload`

#### Scenario: Single-story change
- **WHEN** change `fix-login` has exactly one `##` group with a `Paths` line and no `Story` line
- **THEN** the group is story `fix-login`, and its tests are tagged with `fix-login`

#### Scenario: OpenSpec still reads it
- **WHEN** OpenSpec lists the change's tasks
- **THEN** it counts the checkbox lines as usual and ignores the story lines

### Requirement: Story validator
A shared validator SHALL check a change's stories and report problems in plain language. It SHALL fail when a group lacks `Paths`, a change with more than one group has a group without `Story`, a key repeats, a key has the form `fix-<n>` (reserved for the conductor's fix stories), a `Depends` key is unknown, dependencies form a cycle, a path matches no component in `bobbin.yaml`, or a checkbox line sits outside any group. The planning step, the conductor and the hooks SHALL use this validator.

#### Scenario: Missing paths
- **WHEN** a group has a `Story` line but no `Paths` line
- **THEN** validation fails and names the group

#### Scenario: Missing story key in a multi-story change
- **WHEN** a change has two groups and one of them has no `Story` line
- **THEN** validation fails and names that group

#### Scenario: Cycle
- **WHEN** story `a` depends on `b` and `b` depends on `a`
- **THEN** validation fails and lists the cycle

#### Scenario: Path outside every component
- **WHEN** a story's path matches no component in `bobbin.yaml`
- **THEN** validation fails and names the story and the path

#### Scenario: Reserved key
- **WHEN** a group has `Story: fix-1`
- **THEN** validation fails and says that `fix-<n>` keys are reserved for fix stories

### Requirement: Planning step inside the run
There SHALL be no separate plan command. When `/bobbin:run <change>` finds the change's stories missing or invalid, it SHALL show the validator's problems and offer to fix them. After the human accepts, the planning step SHALL read the change's proposal, spec deltas, design, `tasks.md` and `bobbin.yaml`, and rewrite `tasks.md` into valid stories: add story lines, split oversized groups, and order groups by dependency. It SHALL keep every existing task line, SHALL change no other file and no code, and SHALL NOT commit.

#### Scenario: Stories fixed
- **WHEN** the user runs `/bobbin:run add-upload`, the groups have no story lines, and the user accepts the offer
- **THEN** `tasks.md` passes the story validator and every task line from before is still present

#### Scenario: Offer declined
- **WHEN** the user declines the offer
- **THEN** the run stops, `tasks.md` is unchanged, and the problems stay listed

#### Scenario: Already valid
- **WHEN** `tasks.md` already passes the validator and the change folder is committed
- **THEN** the run starts without a planning step

### Requirement: Review with git
After the planning step, the run SHALL show the `tasks.md` diff and ask the human to review and commit it, and SHALL start only after the commit. A first run SHALL NOT start while the change folder has uncommitted changes. A resumed run reads the plan from the epic branch. So every run works from a plan recorded in git.

#### Scenario: Planning edit committed
- **WHEN** the planning step has rewritten `tasks.md` and the human commits it
- **THEN** the next `/bobbin:run <change>` starts from that commit

#### Scenario: Uncommitted plan
- **WHEN** the user runs `/bobbin:run add-upload`, no epic branch exists, and `tasks.md` has uncommitted edits
- **THEN** the run stops and asks the user to review and commit the change folder first

### Requirement: Real dependencies only
The planning step SHALL declare `Depends` only where one story needs the result of another.

#### Scenario: Independent stories
- **WHEN** two stories have no dependency and no overlapping paths
- **THEN** neither lists the other in `Depends`, so they can run in parallel

### Requirement: Bounded story size
Each story SHALL be sized for one worker attempt in a fresh context. The planning step SHALL split a group that spans several components or several independent behaviors.

#### Scenario: Oversized group
- **WHEN** a group's tasks touch three components
- **THEN** the planning step splits it into stories with dependencies and explains the split in chat

### Requirement: New components are proposed, not assumed
When the change introduces a project that matches no component, the planning step SHALL propose the component in chat, and the validator SHALL fail until the human has added it to `bobbin.yaml`.

#### Scenario: New project in a change
- **WHEN** the change adds a new service folder with no component
- **THEN** the planning step proposes a component and the run cannot start until `bobbin.yaml` contains it

### Requirement: Kept task lines are checked
Before it edits `tasks.md`, the planning step SHALL save a copy of it under `.bobbin/`. When it is done editing, a check SHALL confirm that every checkbox line in the copy is still present in `tasks.md`, with the same text and the same tick, and so is every other content line. The check SHALL ignore task numbers, `##` headings and story lines. The planning step SHALL NOT finish successfully while this check fails.

#### Scenario: Split and renumbered
- **WHEN** the planning step moves `- [ ] 2.3 Add the parser` into a new group as `- [ ] 3.1 Add the parser` and adds `Story` and `Paths` lines
- **THEN** the check passes

#### Scenario: Task reworded
- **WHEN** the planning step changes `- [ ] 2.3 Add the parser` to `- [ ] 2.3 Add a parser`
- **THEN** the check fails, names the missing line, and the planning step restores it before it finishes

#### Scenario: Tick changed
- **WHEN** a task that was ticked in the copy is unticked after the edit
- **THEN** the check fails and names the task

#### Scenario: Verify text dropped
- **WHEN** the planning step drops an indented `Verify with ...` line below a task
- **THEN** the check fails and names the line

### Requirement: Planning copy removed only when safe
The planning step SHALL remove its copy of `tasks.md` only after the kept-lines check passes or the user declines the edit. If it stops while the check fails, it SHALL keep the copy and name the missing lines.

#### Scenario: Copy removed
- **WHEN** the planning step ends with the kept-lines check passing, or because the user declined the edit
- **THEN** no copy of `tasks.md` is left under `.bobbin/`

#### Scenario: Copy kept on failure
- **WHEN** the planning step gives up while a task line is still missing
- **THEN** the copy stays under `.bobbin/`, and the step names the missing lines and says where the copy is

### Requirement: Planning skills from the config
The planning step SHALL read the `skills.planning` list of `bobbin.yaml` (see project-config). With a list, it MAY call the listed skills while it makes the stories valid, and SHALL call no other skills. Without a list, it MAY call the skills that the overall notes name, and SHALL call no other skills. With an empty list it SHALL call no skills.

#### Scenario: Planning skill listed
- **WHEN** `bobbin.yaml` sets `skills: { planning: [compound-engineering:ce-doc-review] }` and the planning step runs
- **THEN** the planning step may call `compound-engineering:ce-doc-review` to review the change's documents

#### Scenario: No planning list
- **WHEN** `bobbin.yaml` has no `skills.planning` list and the overall notes name no skill
- **THEN** the planning step calls no skills

#### Scenario: Skill named in the overall notes
- **WHEN** `bobbin.yaml` has no `skills.planning` list and `notes.overall` says to check plans with the skill `doc-review`
- **THEN** the planning step may call `doc-review`

### Requirement: Planning skills keep the planning rules
A skill called by the planning step SHALL NOT lift the planning rules: the planning step still edits only `tasks.md`, never edits `bobbin.yaml`, and never commits.

#### Scenario: A skill says to commit
- **WHEN** a listed planning skill tells the agent to commit
- **THEN** the planning step does not commit and asks the human to review and commit, as before

### Requirement: Planning list is advisory
The documentation SHALL say that the `skills.planning` list is not enforced by a hook, because the planning step runs in the main session, which the worker guard never checks.

#### Scenario: Documentation
- **WHEN** a user reads the section on limits in `docs/design.md`, which the README links
- **THEN** it says that the `worker` list is enforced and the `planning` list is not

### Requirement: Planning step reads the overall notes
The planning step SHALL read the overall notes of `bobbin.yaml`, including a file they point to, and use them as guidance. It SHALL NOT follow the worker notes or the conductor notes. Notes SHALL NOT lift the planning rules.

#### Scenario: Overall note guides planning
- **WHEN** `notes.overall` says that the API and its client always change together
- **THEN** the planning step takes this into account when it splits the stories

#### Scenario: Conductor note ignored
- **WHEN** `notes.conductor` names a review skill
- **THEN** the planning step does not call it because of that note

### Requirement: Planning step reads the lessons memo
When `openspec/lessons.md` exists, the planning step SHALL read it and apply the lessons that touch the change. Lessons SHALL be advice, not rules: no script or hook checks them. Lessons SHALL NOT lift the planning rules.

#### Scenario: Lesson about a story split
- **WHEN** the memo says that stories touching `src/db/schema.ts` and `src/db/migrations/**` must be one story
- **THEN** the planning step keeps those tasks in one story

#### Scenario: No memo
- **WHEN** `openspec/lessons.md` does not exist
- **THEN** the planning step works as before and says nothing about lessons

### Requirement: Group without work
When a `##` group has no `Story` line, no `Paths` line and no checkbox line, the validator SHALL fail with one problem for that group. The problem SHALL say that the group is not a story and that its notes belong in `design.md`. The validator SHALL NOT also report the missing `Story` and `Paths` lines of that group.

#### Scenario: Workflow follow-up section
- **WHEN** `tasks.md` has two valid stories and a group `## Workflow follow-up` with only the bullet `- Archive the change`
- **THEN** validation fails with one problem that names the group and says that it is not a story

#### Scenario: Group with checkboxes
- **WHEN** a group has a checkbox line but no `Story` and no `Paths` line
- **THEN** validation reports the missing lines, as for every other story

#### Scenario: One story and a follow-up section
- **WHEN** `tasks.md` has one group with `Paths` and no `Story` line, and a group `## Workflow follow-up` without checkboxes
- **THEN** validation reports only the follow-up group

### Requirement: Planning step repairs a group without work
When the human accepts the offer to fix `tasks.md`, the planning step SHALL move the notes of a group without work above the first `##` group and remove the heading. It SHALL keep every line of the notes and SHALL NOT turn them into a story. It SHALL tell the human that the notes can move to `design.md`.

#### Scenario: Follow-up section repaired
- **WHEN** the planning step fixes a `tasks.md` with a `## Workflow follow-up` group that holds two bullets
- **THEN** both bullets stand above the first `##` group, the heading is gone, and the file passes the validator and the kept-lines check

### Requirement: Planning asks for no wording tests
The planning step SHALL NOT keep or write a task that asks for a test of the wording of a prose file. Such a task SHALL state another verification: a command, a link check or a manual check.

#### Scenario: Task asks for a phrase test
- **WHEN** a task says "add a test that the guide mentions the retry limit"
- **THEN** the rewritten task asks to document the retry limit and names a verification that is not a wording test
