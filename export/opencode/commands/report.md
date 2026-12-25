---
description: Show progress, attempts, models, tokens and time of a change's run
argument-hint: <change> [--save]
---

The request was: `$ARGUMENTS`

Call the tool `bobbin_host_report` with the name of the change as `change`, and with `save: true` when the request has `--save`. Show its output in every case and unchanged. Add nothing to the numbers.

With `save`, tell the user to commit `openspec/changes/<change>/bobbin-report.md` with the change. Do not commit it yourself.

When the tool does not exist, tell the user that the Bobbin report is not available on this OpenCode version, and that `/bobbin:setup` checks the host. Run no script and give no numbers of your own.
