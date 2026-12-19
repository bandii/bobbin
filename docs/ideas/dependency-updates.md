# Idea: checking for dependency updates

**Status:** Parked idea, not designed or specified
**Date:** 2026-12-18
**Related:** the installer and `tested-versions.json` ([design §4](../design.md), the `installer` spec), `/bobbin:setup` (the `project-setup` spec), installing the plugin from a local clone ([design §16](../design.md)).
**Question to come back to:** Should Bobbin tell the user when a newer version of something it depends on exists, and help them move to it safely?

## What Bobbin does today

- **OpenSpec** is pinned. The installer compares `openspec --version` with `tested-versions.json` and reports `OTHER VERSION` when they differ, newer or older. It never looks up what is published.
- **Node.js** has a minimum only (`TOO OLD` below it). Newer is always fine.
- **Git, npm, Claude Code** are checked for presence only.
- **The Bobbin plugin** is read in place from the clone. It is as new as the clone; nothing checks the remote.
- **Companion plugins** are listed when present or absent, with no version check.

So a user learns about updates only when something breaks, or when they upgrade OpenSpec themselves and the installer then reports `OTHER VERSION`.

An example:

```
OpenSpec 2.5.0 is published with a fix to the archive skill
  today: Bobbin says nothing; the user stays on 2.4.1, or upgrades on their own
         and gets OTHER VERSION with no hint whether 2.5.0 is safe
  with the idea: --check reports "openspec 2.4.1 (tested), 2.5.0 available, not tested yet"
```

## Options, from least to most effort

### 1. Report available versions (read only)

`install --check` (and `/bobbin:setup`) also asks the registries what is newest: `npm view @fission-ai/openspec version`, `npm view` for Node's release line or the Node.js release index, `git ls-remote` for the Bobbin clone's remote, `claude plugin` output for companions. The report gets a column "available". Nothing is installed. Network failures are reported as "unknown", never as errors.

### 2. Tested-versions as the upgrade gate

A new Bobbin release raises `tested-versions.json`. The installer then offers the upgrade to the newly tested version, with consent, as it does for a missing item today. Versions newer than tested are shown but not offered. This keeps "tested" meaningful: Bobbin only moves users to what it has run against.

### 3. Self-update of Bobbin

`git pull` in the clone when its remote is ahead, then `/reload-plugins`. Risky while a run is in progress, because the plugin is read in place (§16), so it would need a check that no run is active.

## Where to draw the line (current view)

- Option 1 fits: read only, cheap, and it answers "could this be updated?".
- Option 2 is the natural follow-up and matches the existing consent model.
- Option 3 should stay manual: Bobbin should not change its own code under a running conductor.
- Never update Claude Code itself or edit Claude Code settings.

## Open questions

- Check on every `/bobbin:setup`, only with `--check`, or at most once a day? Network calls slow every run otherwise.
- How to test a new OpenSpec version before raising `tested-versions.json`: by hand, or a headless smoke run of the planning skill and archive gate?
- Should a known-bad version list exist (for example "OpenSpec 2.4.0 drops `Story:` lines"), so the check can warn about more than "untested"?
- Companion plugins: report versions only, or keep a tested version for them too?
