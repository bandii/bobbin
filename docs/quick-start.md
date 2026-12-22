# Quick start

You describe a change. Bobbin plans it, builds it and tests it. You decide at the dark steps.

```mermaid
flowchart LR
    idea(["Your idea"]) --> plan["Plan<br/>stories"]
    plan --> commit["Commit<br/>the plan"]
    commit --> run["Build, test,<br/>merge stories"]
    run --> review["Review and<br/>merge the branch"]
    review --> archive["Report<br/>and archive"]
    archive --> commit2["Commit<br/>the archive"]

    classDef you fill:#334155,color:#fff,stroke:#334155
    class commit,review,commit2 you
```

Inside the run, each story has its own worker and its own folder:

```mermaid
flowchart LR
    s1["Story 1<br/>worker"] --> t{"Tests pass?"}
    s2["Story 2<br/>worker"] --> t
    t -->|yes| epic["Branch<br/>bobbin/&lt;change&gt;"]
    t -->|no| retry["Retry, then a<br/>stronger model,<br/>then ask you"]
```

## 1. Install

You need [Claude Code](https://code.claude.com/docs/en/setup), [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org/en/download) 22.20 or newer. In a terminal:

```text
claude plugin marketplace add bandii/bobbin
claude plugin install bobbin@bobbin
```

## 2. Set up your repository

Open Claude Code in the repository and run:

```text
/bobbin:setup
```

Setup asks before each change. Do these three things:

1. Agree to install OpenSpec if it is missing.
2. Check the proposed `bobbin.yaml`. It names the parts of your repository and the commands that test them.
3. Copy the permission rules it shows into `.claude/settings.json`. Without them, Claude Code asks you about every worker command.

Commit `bobbin.yaml` and the `openspec/` folder.

## 3. Start a change

```text
/bobbin:go add CSV export for orders
```

A file works too: `/bobbin:go docs/export.md`. Bobbin writes the plan to `openspec/changes/<change>/`.

## 4. Commit the plan

Read the plan, above all `tasks.md`. Each `##` group is one story:

```markdown
## 1. Export endpoint
Story: endpoint
Paths: src/Api/Export/**, test/Api/Export/**

- [ ] 1.1 Add GET /orders/export returning CSV; verify with an API test
```

Commit the folder. Then choose "continue here", or open a fresh session and run `/bobbin:go` again. A fresh session is better for a large change.

## 5. Let it run

Bobbin builds the stories and merges them into the branch `bobbin/<change>`. Your own checkout stays as it is. When a story fails after all attempts, Bobbin asks you what to do.

Interrupted? Run `/bobbin:go` again. It continues where it stopped.

## 6. Review and archive

1. Review the branch `bobbin/<change>` and merge it, for example with a pull request. Update your local main branch.
2. Tell Bobbin that you merged it, or run `/bobbin:go` again.
3. Bobbin offers to save the report, archives the change and cleans up.
4. Commit the result.

## Step by step instead of `/bobbin:go`

```text
/openspec-propose add CSV export for orders
/bobbin:run add-csv-export                 add "sequential" or a number to limit the workers
/bobbin:report add-csv-export --save
/openspec-archive-change add-csv-export
```

## Next

- [Settings in `bobbin.yaml`](design.md#5-bobbinyaml): models, retries, notes, MCP servers and skills
- [How a run works](design.md#7-a-run)
- [What the guards do not catch](design.md#13-guards-and-their-limits)
