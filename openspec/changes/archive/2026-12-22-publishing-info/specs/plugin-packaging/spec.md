# Spec Delta

## ADDED Requirements

### Requirement: Privacy and safety file
The repository SHALL hold `docs/privacy-and-safety.md`. It SHALL say what Bobbin reads, writes, runs and blocks, and what leaves the user's machine. It SHALL name each hook and what the hook sees. The README SHALL link to it before the install commands.

#### Scenario: User checks before the install
- **WHEN** a user reads the README from the top
- **THEN** the link to the privacy and safety file comes before the first install command

#### Scenario: Report reads sessions
- **WHEN** a user reads the file
- **THEN** it says that `/bobbin:report` reads the saved Claude Code sessions of the project, which data it takes from them, and that Bobbin's script sends nothing, while the printed report is part of the Claude Code session

#### Scenario: New hook
- **WHEN** a hook is added to the plugin and the file does not name it
- **THEN** a test fails

### Requirement: No network access from plugin code
The code in the plugin SHALL NOT open a network connection. The privacy and safety file SHALL name the programs that Bobbin starts and that can use the network by themselves, such as `npm`, `openspec` and the test commands of the user.

#### Scenario: Network module added
- **WHEN** a script, hook or library file of the plugin loads a network module of Node.js or calls `fetch`
- **THEN** a test fails

### Requirement: Help for users
The README SHALL show at least three example prompts and say where to get support and where to report a security problem. The quick start SHALL have a troubleshooting section.

#### Scenario: User needs help
- **WHEN** a user has a problem with Bobbin
- **THEN** the README leads to the troubleshooting section and to the issue page

### Requirement: Listing links
The plugin manifest SHALL hold a display name and links to the home page, repository, documentation, support page and privacy and safety file. A link to a file of this repository SHALL point to a file that exists. The manifests SHALL NOT hold an email address.

#### Scenario: File renamed
- **WHEN** `docs/privacy-and-safety.md` is renamed and the manifest still has the old link
- **THEN** a test fails
