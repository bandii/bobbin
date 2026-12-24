# Spec Delta

## MODIFIED Requirements

### Requirement: Zero-test guard
The gate SHALL fail a story when it changes a file that does not end in `.md`, its owning components include at least one with `tests` globs, and no line the diff adds to a file matching those globs carries the change tag, even if the runner reports success. Components with `tests: none` SHALL NOT require a tagged test. Fix stories SHALL be exempt from this guard and SHALL run their owning components' `component` steps instead of `story` steps.

#### Scenario: Filter matched nothing
- **WHEN** the story step exits with success but no added line in a changed test file carries the change tag
- **THEN** the gate blocks with the reason "no tagged tests for <change>" and names the story ID

#### Scenario: Tag in an added line
- **WHEN** story `add-upload.parser` adds the line `test('@add-upload parses a header', ...)` to a test file and its steps pass
- **THEN** the guard is satisfied

#### Scenario: pytest-style tag
- **WHEN** story `add-upload.parser` adds `@pytest.mark.add_upload` to a test file and its steps pass
- **THEN** the guard is satisfied

#### Scenario: Tag only in old lines
- **WHEN** story `add-upload.limits` edits a test file whose existing lines already carry `@add-upload`, and none of the lines it adds carries the tag
- **THEN** the gate blocks with "no tagged tests for add-upload"

#### Scenario: Fix story
- **WHEN** the story ID has the form `<change>.fix-<n>` and the selected components' `component` steps pass
- **THEN** the worker may finish without a tagged test

#### Scenario: Component without tests
- **WHEN** a story changes only files of a component with `tests: none` and that component's story steps, if any, pass
- **THEN** the worker may finish without a tagged test

#### Scenario: Mixed components
- **WHEN** a story changes files of `docs` (`tests: none`) and `core` (with `tests` globs) and adds no tagged line under `core`'s globs
- **THEN** the gate blocks with "no tagged tests for <change>"

#### Scenario: Prose-only story
- **WHEN** a story changes only `README.md` and `docs/guide.md` in a component with `tests` globs, adds no tagged line, and its steps pass
- **THEN** the worker may finish without a tagged test

#### Scenario: Prose-only story with a failing step
- **WHEN** a story changes only `.md` files and a story step fails
- **THEN** the worker is blocked with the step name and its output tail

#### Scenario: Prose and code
- **WHEN** a story changes `README.md` and `src/a.js` in a component with `tests` globs and adds no tagged line
- **THEN** the gate blocks with "no tagged tests for <change>"
