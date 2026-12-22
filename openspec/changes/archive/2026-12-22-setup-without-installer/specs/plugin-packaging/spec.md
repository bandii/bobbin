# Spec Delta

## ADDED Requirements

### Requirement: Free license
Bobbin SHALL be free for everyone to use, change and share under the MIT license. The repository root and the plugin folder SHALL each hold a `LICENSE` file with the same MIT text, because a marketplace install copies only the plugin folder. The plugin manifest SHALL name the same license.

#### Scenario: Marketplace install
- **WHEN** a user installs the plugin from a marketplace
- **THEN** the installed folder holds the `LICENSE` file, and `plugin.json` says `MIT`

#### Scenario: Bundled code
- **WHEN** the plugin ships code from another project, such as js-yaml
- **THEN** the license file of that project stays next to the code
