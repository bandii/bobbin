---
name: bobbin-scan
description: Scan the repository and propose a bobbin.yaml, or add new components to an existing one. Used by /bobbin:setup, and when the user asks to create or update bobbin.yaml.
---

# bobbin-scan

You propose `bobbin.yaml` from what the repository contains. The human approves before anything is written. This skill is the one case where an agent may write `bobbin.yaml`, and only after approval.

## Script calls

All detection and checks go through one script. Every call starts with `node`, so one permission rule `Bash(node:*)` covers it:

- `node "${CLAUDE_PLUGIN_ROOT}/scripts/scan.js" detect`
- `node "${CLAUDE_PLUGIN_ROOT}/scripts/scan.js" try '<step JSON>'` with the step JSON in single quotes, for example `'{"name":"test","cmd":["npm","test","--","-t","@{id}"]}'`.
- `node "${CLAUDE_PLUGIN_ROOT}/scripts/scan.js" validate` checks the `bobbin.yaml` on disk.
- `node "${CLAUDE_PLUGIN_ROOT}/scripts/scan.js" validate --stdin` checks YAML you pass in a quoted heredoc, so the shell expands nothing in it:

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/scan.js" validate --stdin <<'EOF'
<the YAML>
EOF
```

Do not add anything before `node` and do not pipe or redirect the output.

## Procedure

1. **Detect.** Run `detect`. It prints `{ ok, projects, proposal, questions, existing }`. When `existing` is not null and lists no new components and there are no questions, say that `bobbin.yaml` is up to date and stop.
2. **Questions.** Ask each entry of `questions` one at a time, with its `message` and `options`. Apply each answer to the proposal. Never guess an answer.
3. **Sample run.** Before you run anything, name the command you will run and say that it runs the repository's real test command, with the sample ID `bobbin-scan.sample`. Then run `try` for each `story` step. Report for each component the exit code and the verdict. Decide the verdict from the exit code only, never from a test count in the `tail`. The tail is evidence for the human. For example `node --test` prints `tests 1` for a run in which no test ran. The human can say "skip": then record the filter as unchecked.
   - Exit code 0: the filter selected zero tests and the runner still reports success. Give this warning: "The runner exits with success when the filter matches nothing, so the verify gate relies on its own check of the story's test files."
   - `zeroMatchCode: true`: the runner reports the zero matches itself. Say so.
   - Any other non-zero code, or a start error (`try` exits 2): a real problem such as bad filter syntax or a build error. Show the tail and ask how to change the filter.
4. **Validate the proposal.** Dump the proposal (with the changes from steps 2 and 3) as YAML and run `validate --stdin` with the quoted heredoc. Fix the errors, or ask the human when the fix is not clear.
5. **Show.** For a new file, show the whole YAML. For an existing file, show only the added component blocks. Mention that a component can get `models: { worker: opus }` or `models: { worker: haiku }` for harder or easier work. Add component `models` only when the human asks. If the proposal has a `full` step for an existing file, name it in chat; do not write it.
6. **Approve.** Ask the human to approve. On a decline, write nothing and stop.
7. **Write.** As below. Then run `validate` and report the result.
8. **MCP hint.** Skip this step when `/bobbin:setup` started the scan (its skill arguments say so): setup shows the hint itself. Otherwise collect the distinct `<server>` parts of your own `mcp__<server>__<tool>` tools and run `node "${CLAUDE_PLUGIN_ROOT}/scripts/setup.js" check --servers <a,b>` (an empty value `--servers ""` when you have no such tool). List each name in `mcp.unlisted` as available to the session but not allowed to workers, and show the entry to add to `mcp` in `bobbin.yaml`. Do not guess which server is an IDE server. When `mcp.none` is true, say that an editor's own MCP server (JetBrains, VS Code and others) gives workers editing and refactoring tools, and that the user enables it in the editor and adds it with `claude mcp add`, using the command the editor shows. Change no file for the hint.

## Writing the file

- **New file.** Write the YAML with the Write tool. Put the top-level keys in the order of the proposal. Start the file with the comment line `# Proposed by bobbin-scan; owned by you. Edit freely.`
- **Existing file.** Use the Edit tool as a text edit only. Do not load and dump the YAML, because that drops comments.
  - First check that `components:` is in block style. When it is in flow style (`components: { ... }`), show the block and ask the human to paste it. Do not edit.
  - Insert each approved component block at the end of the `components:` map. Match the indentation of the file. Change no other line.
  - A tag note for a new framework goes into the new component block as its own `test_tagging`. Leave the top-level `test_tagging` as it is.
  - Do not write to `full:`.
  - Keep comments, `notes` and all existing values unchanged.
- After writing, run `validate`. When it fails, show the errors and ask the human. Do not change the file again on your own.
