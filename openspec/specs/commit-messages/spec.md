# commit-messages Specification

## Purpose

Defines how Bobbin chooses the text of the commits it makes on the epic branch: the target repository's own commit rules first, Conventional Commits otherwise.

## Requirements

### Requirement: Conductor writes the message
The conductor SHALL write the message of each commit that Bobbin makes: the commit of a story and the commit of an edited plan. It SHALL pass the message to the script that makes the commit: the landing call of the tier script for a story, and the epic script for a plan. Workers SHALL NOT write commit messages.

#### Scenario: Story commit
- **WHEN** the worker of `add-upload.parser` returns `RESULT: done`
- **THEN** the conductor writes a message for the story and passes it to `tier.js land`

#### Scenario: Plan commit
- **WHEN** the human approves an edit of `tasks.md` on the epic branch
- **THEN** the conductor writes a message for the plan edit and passes it to `epic.js commit-plan`

### Requirement: Repository rules come first
When the target repository states commit rules, the conductor SHALL follow them. The rules come from the instructions that Claude Code loads into the session (`CLAUDE.md` files, their imports and `.claude/rules`) and from `AGENTS.md` at the repository root. Bobbin SHALL NOT keep its own setting for the commit format.

#### Scenario: Rule in CLAUDE.md
- **WHEN** the repository's `CLAUDE.md` says "Start each commit subject with the ticket key, for example `UP-12: ...`" and the change names ticket `UP-12`
- **THEN** the commit of `add-upload.parser` has a subject like `UP-12: parse upload headers`

#### Scenario: Rule only in AGENTS.md
- **WHEN** the repository has no `CLAUDE.md` and its root `AGENTS.md` says "Write commit subjects in the imperative, with no prefix"
- **THEN** the commit of `add-upload.parser` has a subject like `Parse upload headers`, with no type prefix

### Requirement: Conventional Commits by default
When the repository states no commit rules, the conductor SHALL write a Conventional Commits 1.0.0 message: `<type>(<change>): <summary>`. It SHALL choose the type from the work: `fix` for a fix story, `docs` for a plan edit, and for a story the type that fits its work (`feat`, `fix`, `refactor`, `test`, `docs`, `build`, `ci`, `perf`, `style` or `chore`).

#### Scenario: Feature story
- **WHEN** the repository has no commit rules and story `add-upload.parser` adds a parser
- **THEN** its commit subject is like `feat(add-upload): parse upload headers`

#### Scenario: Fix story
- **WHEN** the repository has no commit rules and fix story `add-upload.fix-1` repairs the full run
- **THEN** its commit subject starts with `fix(add-upload): `

#### Scenario: Plan edit
- **WHEN** the repository has no commit rules and the human approves a split of a story
- **THEN** the plan commit subject starts with `docs(add-upload): `

### Requirement: Story trailer
The epic script SHALL end every story commit with exactly one `Story: <id>` trailer, whatever message the conductor passes. It SHALL drop any `Story:` line from the given message, and SHALL keep the other trailers of the message.

#### Scenario: Message without the trailer
- **WHEN** the conductor passes `feat(add-upload): parse upload headers` for `add-upload.parser`
- **THEN** the commit message ends with the trailer `Story: add-upload.parser`

#### Scenario: Message with its own trailers
- **WHEN** the conductor passes a message that ends with `Refs: UP-12`
- **THEN** the commit keeps `Refs: UP-12` and has `Story: add-upload.parser` in the same trailer block

#### Scenario: Wrong trailer in the message
- **WHEN** the conductor passes a message that contains `Story: add-upload.model` for story `add-upload.parser`
- **THEN** the commit has only the trailer `Story: add-upload.parser`

### Requirement: Default message of the script
When the epic script gets no message, it SHALL write a Conventional Commits message: `feat(<change>): <story title>` for a story, `fix(<change>): <story title>` for a fix story, and `docs(<change>): edit plan` for a plan edit.

#### Scenario: Integrate without a message
- **WHEN** `epic.js integrate add-upload.parser --change add-upload` runs without `--message` and the story's heading is `2. Upload parser`
- **THEN** the commit subject is `feat(add-upload): Upload parser`

#### Scenario: Commit-plan without a message
- **WHEN** `epic.js commit-plan add-upload` runs without `--message`
- **THEN** the commit subject is `docs(add-upload): edit plan`

### Requirement: Rejected message
When a commit fails because a `commit-msg` hook rejects the message, the conductor SHALL read the hook's output, rewrite the message and make the same script call again. This SHALL NOT count as a failed attempt. When the second message is rejected too, the conductor SHALL hold the story and ask the human, or stop in a headless run.

#### Scenario: Hook rejects the first message
- **WHEN** the landing call stops at stage `commit` and the output says commitlint rejected the subject case
- **THEN** the conductor writes a new message that fixes the subject case and makes the landing call again, and the attempt count stays the same

#### Scenario: Hook rejects twice
- **WHEN** the hook also rejects the second message
- **THEN** the conductor holds the story, shows the hook output, and asks the human

#### Scenario: Other commit failure
- **WHEN** the landing call stops at stage `commit` and the output does not come from a `commit-msg` hook
- **THEN** the attempt is failed, as before
