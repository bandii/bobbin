# Spec Delta

## ADDED Requirements

### Requirement: Config check
Before the story check, `/bobbin:go` SHALL validate `bobbin.yaml`. When the file is missing or invalid, it SHALL show the errors, point to `/bobbin:setup` or to the file, and end. It SHALL NOT offer the planning step for a config error, and it SHALL NOT edit `bobbin.yaml`.

#### Scenario: Typo in bobbin.yaml
- **WHEN** a component in `bobbin.yaml` has a step whose `cmd` is a string, and the user calls `/bobbin:go add-upload`
- **THEN** the step is `config`, the error is shown, the planning step is not offered, and the call ends

#### Scenario: Unowned file does not stop the flow
- **WHEN** every story of `add-upload` is ticked, the epic branch is merged, and the tracked file `assets/logo.png` belongs to no component
- **THEN** the step is `archive`

## MODIFIED Requirements

### Requirement: Story check
After proposing, and whenever the stories are missing or invalid, `/bobbin:go` SHALL run the story validator and offer the planning step of change-planning, with the same rules as inside `/bobbin:run`. The story check SHALL run only when `bobbin.yaml` is valid.

#### Scenario: Invalid stories after proposing
- **WHEN** the new `tasks.md` has a group without `Paths`
- **THEN** the problems are shown and the planning step is offered
