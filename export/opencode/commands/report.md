---
description: Show progress, attempts, models, tokens and time of a change's run
argument-hint: <change> [--save] | --all
---

The request was: `$ARGUMENTS`

Call the tool `bobbin_host_report` with the name of the change as `change`, and with `save: true` when the request has `--save`. When the request has `--all`, call it with `all: true` and no `change` instead: it shows what fills the context of the workers and the conductor over all runs of this repository, and writes no file. `--all` takes no change name and no `--save`; when the request has one too, pass it as well, so the tool answers with the error. Show its output in every case and unchanged. Add nothing to the numbers.

With `save`, tell the user to commit `openspec/changes/<change>/bobbin-report.md` with the change. Do not commit it yourself.

When the tool does not exist, tell the user that the Bobbin report is not available on this OpenCode version, and that `/bobbin:setup` checks the host. Run no script and give no numbers of your own.
