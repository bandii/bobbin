---
description: Show progress, attempts, models, tokens and time of a change's run
argument-hint: <change> [--save] | --all
---

Run this command from the repository root and show its output to the user unchanged:

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/report.js" $ARGUMENTS
```

The script only reads. It exits 0 when it printed the report, 1 when the change is unknown (the output lists the known changes), and 2 on an error. Show the output in every case and add nothing to the numbers.

With `--save`, the script has also written `openspec/changes/<change>/bobbin-report.md`. Tell the user to commit that file with the change. Do not commit it yourself.

With `--all`, the script prints what fills the context of the workers and the conductor over all runs of this repository, not the report of one change. It writes no file. `--all` takes no change name and no `--save`.
