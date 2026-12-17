# Idea: ingesting work from external trackers

**Status:** Parked idea, not designed or specified
**Date:** 2026-12-16
**Related:** `/bobbin:go` (the `guided-flow` spec, [design §8.2](../design.md)), where a tracker would be one more source next to text and files.
**Question to come back to:** How should features and tasks from the outside world (for example PRD pages in Confluence and epics and stories in Jira) get into OpenSpec and Bobbin?

## Mapping

```
  Confluence PRD  ---->  OpenSpec change (proposal, specs, design)
  Jira epic       ---->  OpenSpec change
  Jira story      ---->  a tasks.md group (one or more Bobbin stories)
```

Jira stories are sized for user value, while Bobbin stories are sized for one worker attempt. One Jira story can therefore become several Bobbin stories, never the reverse. That points to a reference from Bobbin stories to Jira, not to renaming Bobbin stories after Jira issues.

## Options, from least to most effort

### 1. Naming only (no Bobbin change)

- Change name: the Jira epic key plus a slug, e.g. `proj-123-csv-export`.
- Story key: the Jira story key, e.g. `Story: proj-456`. This works only when one Jira story is one Bobbin story.
- `proposal.md` links the PRD page and the epic.

Commit trailers and test tags then carry the Jira keys. One catch: Jira links commits only when the message contains the key in uppercase (`PROJ-456`), and Bobbin keys are lowercase.

### 2. An optional `Ref:` line in a group (small Bobbin change)

```markdown
## 2. Export button
Story: button
Ref: PROJ-456
Paths: web/src/orders/**
```

- Bobbin does not interpret it. It copies it into the worker's instructions, the merge commit (`Refs: PROJ-456`, uppercase, so Jira links it), and the report.
- Several groups can share one `Ref`, which covers the case where one Jira story becomes several Bobbin stories.
- The proposal holds the PRD URL and the epic key at the change level.

### 3. Import and sync through a connector (outside Bobbin)

- **In:** `/openspec-propose` reads the PRD and the epic's stories through an Atlassian MCP connector and writes the change with `Ref:` lines filled in. This is plain OpenSpec plus a connector. A rule in `openspec/config.yaml` such as "if the proposal names a Jira epic, add `Ref:` to each group" covers most of it.
- **Out:** moving Jira issues to the next status when stories merge, or posting `/bobbin:report` as a comment. This writes to an outside system, so it must be explicit: a note in `bobbin.yaml` that the conductor follows through the connector, or a separate small plugin.

## Where to draw the line (current view)

- **In Bobbin:** at most the `Ref:` line. It is a string that flows into commits and the report. Bobbin knows nothing about Jira.
- **Not in Bobbin:** creating or updating issues in a tracker. That would be a ticket store again, only remote, with the costs that made us drop Beads: a second source of truth, syncing and its failure modes.
- **Left to OpenSpec and a connector:** turning a PRD into a change. OpenSpec has no plugin system as far as we know; it has `config.yaml` context and rules, and custom schemas.

## Open questions

- Is the tracker where stories are **decided** (a PM splits the epic) or only where they are **reported**? If decided there, Bobbin should follow that split through `Ref:`. If only reported, naming conventions may be enough.
- Is the import a one-time step when a change is proposed, or does the PRD keep changing, so that the change must be refreshed?
- Which trackers matter besides Jira and Confluence (GitHub Issues, Linear)? The `Ref:` line should stay tracker-neutral.
- Is reporting back (status, report comment) wanted at all, and who is allowed to trigger writes to the tracker?
