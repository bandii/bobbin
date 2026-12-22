# Design

## Context

See proposal.md for the reason. `plugin/lib/setup.js` returns a `machine` list. Each item that is not ready has a `fix` text. Today that text names the installer, except for an `openspec` version difference.

`machineReady` is false when an item is `missing` or `too-old`. Setup stops there, before the step that runs `openspec init`. So a user without skills never reaches the command that would install them.

Checked on 2026-12-22 with OpenSpec 2.4.2 on Windows, with empty home folders:

| Case | Result of `openspec init --tools claude --scope global --no-animation --no-copilot-cloud` |
|---|---|
| Fresh repository | Creates `openspec/` and installs 7 skills machine-wide |
| Initialized repository, edited `config.yaml`, no skills | Installs 7 skills; no file in the repository changes |

Where the skills land depends on the scope:

| Case | Without `--scope` (today) | With `--scope global` |
|---|---|---|
| `OPENSPEC_SKILLS_SCOPE=project` | In the repository, none on the machine | On the machine, none in the repository |
| The repository already has its own skills | They stay in the repository | On the machine; OpenSpec **removes** them from the repository |

OpenSpec also reads a saved `skillsScope` setting (seen in its code, not tested).

The skills land in `~/.agents/skills`, with links in `~/.claude/skills`. `skillsInstalled` finds them there.

## Goals / Non-Goals

**Goals:**
- A user who has only the plugin can finish setup.

**Non-Goals:**
- Install Git, Node.js or npm. These need a package manager or administrator rights.
- Change the installer, or move it into the plugin. The plugin keeps no shell scripts.
- Make the installer notice a Bobbin plugin from another marketplace. That is a separate fix.
- Update the README and the docs.

## Decisions

### 1. The command runs the installs, the script only checks

`setup.js check` stays read-only. The command text asks with `AskUserQuestion` and runs the `fix` command. An install subcommand in `setup.js` was rejected: it adds code and tests for two fixed commands.

### 2. `fix` holds a command or a page

| Item | `fix` |
|---|---|
| `git` | `install Git from https://git-scm.com/downloads` |
| `node` | `install Node.js <tested> or newer from https://nodejs.org/en/download` |
| `openspec` | `npm install -g @fission-ai/openspec@<tested>` |
| `openspec-skills` | `openspec init --tools claude --scope global --no-animation --no-copilot-cloud` |

The texts are the same on every platform. The `platform` option of `machineChecks` has no other use, so it goes away. The states and `machineReady` do not change.

### 3. One command for the repository and the skills

Setup uses the same `openspec init` command when `openspec/` is missing, when the skills are missing, and when both are. It runs in the repository root. The installer uses a temporary folder for this, because it has no repository. Setup does not need one (see the table in Context).

`--scope global` is the bug fix. A flag wins over the environment and the saved setting, so the skills never land in the repository.

Skills that a repository already holds count as installed. Setup does not run the command for them, because it would remove files that a team may have committed on purpose. One case is left: the repository has its own skills but no `openspec/` folder. Then setup says before the question that the command removes those skills from the repository.

### 4. Order of the steps in `setup.md`

1. When the check cannot start because `node` is not found, or its `error` says that `git` is not found, name the program and its page, and stop. Read the minimum Node.js version from `tested-versions.json` in the plugin folder.
2. `git` missing, or `node` missing or too old: show `fix` and stop.
3. `openspec` missing: show `fix`, ask, run it, and check again. On a decline or an error, stop.
4. `openspec` in state `other-version`: ask "Install the tested version", "Continue" or "Stop". In state `newer`: ask "Continue" or "Stop", and show the command.
5. Not initialized, or skills missing: show the `openspec init` command, ask once, run it, and check again. On a decline or an error, stop.

Setup never uses `sudo` and never tries a second install method. A failed `npm install -g` needs a decision from the human.

After it installs skills, setup says to start a new Claude Code session when `/openspec-propose` is not available yet.

A headless session cannot answer, so the existing headless rule applies: setup installs nothing and reports the commands.

### 5. The update hint names no marketplace

The line becomes: turn on auto-update in `/plugin` for the marketplace you installed Bobbin from, or run `claude plugin update bobbin@<marketplace>`.

### 6. MIT license, two equal files

MIT stays the license, because the manifest already names it and it lets everyone use, change and sell Bobbin. The copyright line is `Copyright (c) 2026 bandii`, the author in `plugin.json`. The file exists twice, because a marketplace install copies only `plugin/`. A test keeps both equal. A symlink was rejected: the plugin directory does not accept one.

## Risks / Trade-offs

- [Setup now changes the machine] → Only two fixed commands, each shown first and run after a yes.
- [`npm install -g` replaces an older `openspec` that another project uses] → Setup asks first and shows both versions.
- [A newer OpenSpec may treat a second `init` differently] → Setup lists the changes from `git status --porcelain` before and after the command.
- [The purpose text of the main `project-setup` spec says that machine preparation is the installer's job] → A delta cannot change it. Edit it by hand at the archive (see "At the archive").

## Manual checks

Use a stable copy of the plugin that has no `install/` folder next to it. Copy only `plugin/` to a new folder outside this repository, and load it with `claude --plugin-dir <copy>`. Use a machine or a virtual machine without OpenSpec.

1. In a fresh scratch repository, run `/bobbin:setup` and answer yes. Confirm that the CLI and the skills are installed, that `openspec/` exists, that the repository has no `.claude/skills` or `.agents` folder, and that setup asked once for the `openspec init` command.
2. Remove the skills and run `/bobbin:setup` again. Confirm that it offers the command and that `git status` shows no change in `openspec/`.
3. Run `claude -p "/bobbin:setup" --plugin-dir <copy>` without the skills. Confirm that it installs nothing and names the command.
4. Set `OPENSPEC_SKILLS_SCOPE=project` and repeat step 1 in a new scratch repository without the skills. Confirm that the skills are in the home folder and not in the repository.
5. In each run, confirm that no text names `install.ps1`, `install.sh` or a clone.

## At the archive

Change the last sentence of the purpose in `openspec/specs/project-setup/spec.md` to: "It installs OpenSpec with the user's consent; other machine tools are left to the user or the optional installer."
