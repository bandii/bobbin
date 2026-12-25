---
name: bobbin:bobbin-scan
description: Scan the repository and propose a bobbin.yaml, or add new components to an existing one. Used by /bobbin:setup, and when the user asks to create or update bobbin.yaml.
---

# bobbin-scan

You propose `bobbin.yaml` from what the repository contains. The human approves before anything is written. This skill is the one case where an agent may write `bobbin.yaml`, and only after approval.

## Script calls

All detection and checks go through one script, run with the `shell` tool. Every call starts with `node`, so one `shell` allow rule for `node *` covers it:

- `node "{{BOBBIN_ROOT}}/generated/scripts/scan.js" detect`
- `node "{{BOBBIN_ROOT}}/generated/scripts/scan.js" try '<step JSON>'` with the step JSON in single quotes, for example `'{"name":"test","cmd":["npm","test","--","-t","@{change}( |$)"]}'`. The script fills `{change}` with a sample change name.
- `node "{{BOBBIN_ROOT}}/generated/scripts/scan.js" validate` checks the `bobbin.yaml` on disk.
- To check YAML before it goes into `bobbin.yaml`, use a scratch file:
  1. Write the YAML to `.bobbin/scan/bobbin.yaml` with the `write` tool. When the file is left from an earlier scan, read it first, then overwrite it.
  2. Run `node "{{BOBBIN_ROOT}}/generated/scripts/scan.js" validate --file .bobbin/scan/bobbin.yaml`. The path must be inside `.bobbin/`, which git ignores.

Do not add anything before `node` and do not pipe or redirect the output.

## Procedure

Ask with the `question` tool. Headless (`opencode run`): when it is not available, is rejected or returns no answer, write nothing, report what you found and the next step, and stop.

1. **Detect.** Run `detect`. It prints `{ ok, projects, proposal, questions, existing }`. When `existing` is not null and lists no new components and there are no questions, say that `bobbin.yaml` is up to date and stop. When `existing.componentsStyle` is `flow`, say at once that you will not edit the file and will show the blocks to paste instead. Still do the steps below.
2. **Questions.** Ask each entry of `questions` one at a time, with its `message` and `options`. Apply each answer to the proposal. Never guess an answer.
3. **Sample run.** Before you run anything, name the command you will run and say that it runs the repository's real test command, with the sample ID `bobbin-scan.sample`. Then run `try` for each `story` step. Report for each component the exit code and the verdict. Decide the verdict from the exit code only, never from a test count in the `tail`. The tail is evidence for the human. For example `node --test` prints `tests 1` for a run in which no test ran. The human can say "skip": then record the filter as unchecked.
   - Exit code 0: the filter selected zero tests and the runner still reports success. Give this warning: "The runner exits with success when the filter matches nothing, so the verify gate relies on its own check of the story's test files."
   - `zeroMatchCode: true`: the runner reports the zero matches itself. Say so.
   - Any other non-zero code, or a start error (`try` exits 2): a real problem such as bad filter syntax or a build error. Show the tail and ask how to change the filter.
4. **Validate the proposal.** Use the proposal with the changes from steps 2 and 3, and check it with the scratch file and `validate --file`, before you show anything.
   - New file: validate the whole proposal as YAML.
   - Existing file: validate the merged text, not the proposal alone. Read `bobbin.yaml`, insert the new component blocks at the end of the `components:` map, and change nothing else. When `existing.componentsStyle` is `flow`, insert them inside the braces as flow-style entries.
   - Errors from the merged text are real, also when they name an existing component. Fix the new blocks and validate again, or ask the human when the fix is not clear or is in the existing part of the file.
5. **Show.** For a new file, show the whole YAML. For an existing file, show only the added component blocks. Mention that a component can get `models: { worker: opus }` or `models: { worker: haiku }` for harder or easier work. For OpenCode, propose direct role references first: `worker`, `escalator` and `fixer` in the top-level `opencode.models`, each a `provider/model` reference with an optional `#variant`. Say that a direct reference covers its role in every component, so component aliases make no difference for that role in OpenCode, and that a component cannot have its own `opencode` block. Mention alias mappings (for example `opencode.models.sonnet`) only as the compatibility fallback for a role without a direct reference. Propose missing references in chat. Add component `models` or `opencode.models` entries only when the human asks or approves them. If the proposal has a `full` step for an existing file, name it in chat; do not write it.
6. **Approve.** Ask the human to approve. On a decline, write nothing and stop.
7. **Write.** As below. Then run `validate` and report the result.
8. **MCP hint.** Skip this step when `/bobbin:setup` started the scan: setup shows the hint itself. Otherwise call the tool `bobbin_host_setup`, which changes nothing, and read `mcp` in its result. When the call fails or `mcp` is null, say that the MCP servers could not be listed. List each name in `mcp.unlisted` as available to the session but not allowed to workers, and show the entry to add to `mcp` in `bobbin.yaml`. Do not guess which server is an IDE server. When `mcp.none` is true, say that an editor's own MCP server (JetBrains, VS Code and others) gives workers editing and refactoring tools, and that the user enables it in the editor and adds it with `opencode mcp add`, using the command or address the editor shows. Change no file for the hint.

## Writing the file

- **New file.** Write the YAML with the `write` tool. Put the top-level keys in the order of the proposal. Start the file with the comment line `# Proposed by bobbin-scan; owned by you. Edit freely.`
- **Existing file.** Use the `edit` tool as a text edit only. Do not load and dump the YAML, because that drops comments.
  - Decide from the value that `detect` reported, not by eye:
    - `existing.componentsStyle` is `block`: edit the file. Insert exactly the validated blocks at the same place as in the merged text, the end of the `components:` map. Match the indentation of the file. Change no other line.
    - `existing.componentsStyle` is `flow`: do not edit the file. Show exactly the validated blocks and ask the human to paste them at the end of the `components:` map. Run `validate` only after the human has pasted them.
  - A tag note for a new framework goes into the new component block as its own `test_tagging`. Leave the top-level `test_tagging` as it is.
  - Do not write to `full:`.
  - Keep comments, `notes` and all existing values unchanged, except an approved `opencode.models` entry.
- After writing, run `validate`. When it fails, show the errors and ask the human. Do not change the file again on your own.
