# Design

## Context

See proposal.md - Why. Today `detect` returns `existing: { components, newComponents }`, which it builds from the parsed YAML. The parsed data has no style information. Step 4 of the skill passes the fresh proposal to `validate --stdin` in a quoted heredoc. Step 7 validates the file after the Edit, and the skill must not change the file again after that check.

The headless scan test of 2026-12-20 (docs/design.md, "Observed in a headless test", `scan`) found the open problem. Claude Code's own shell check refused `validate --stdin <<'EOF'` with flow-style YAML such as `{ name: test, cmd: [...] }` ("Contains brace with quote character"). Allow rules do not change that check. The session then validated a block-style rewrite, not the text it wrote.

## Goals / Non-Goals

**Goals:**
- Catch a bad merge before the file changes.
- Validate exactly the text that will be written, whatever YAML style it uses.
- Base the "do not edit" decision on a value that the script reports.
- Make the check work the same way on Windows, macOS and Linux, from Bash or PowerShell.

**Non-Goals:**
- No automatic conversion of a flow-style map to block style.
- No change to the config validator.

## Decisions

### 1. The skill builds the merged text and validates it

For an existing file, step 4 changes as follows:

1. Read `bobbin.yaml`.
2. Build the merged text: the file's text with each new component block inserted at the end of the `components:` map.
3. Validate that merged text (decision 3).

After approval, the Edit inserts the same blocks at the same place. The validation after the write (step 7) stays as a safety net. For a new file, step 4 validates the whole proposal, as today.

The fresh proposal is the wrong input in both directions:
- **False error.** The file owns `shared/**` as a component named `lib`. `detect` already gives the new `web` component `depends_on: [lib]`. The fresh proposal has no `lib`, so it fails with `unknown-dependency`, but the merged file passes. A run of `buildProposal` confirmed this.
- **Missed error.** The file has `lib` with `depends_on: [web]`, and the new `web` depends on `lib`. Only the merged text shows the `dependency-cycle` error.

Alternatives considered:
- A `scan.js merge` subcommand that inserts the blocks and prints the merged text. Rejected: a second YAML text editor in the script, and the Edit still has to match it.
- Validate only after the write. Rejected: this is the current gap.

### 2. `detect` reports `existing.componentsStyle`

`detect` reads the raw text of `bobbin.yaml` and adds `componentsStyle: "block" | "flow"` to `existing`. A small text check in `plugin/lib/scan.js` does the work:

- `block`: a top-level line `components:`, with nothing after it except an optional `# comment`.
- `flow`: anything else, for example `components: { ... }`, an anchor or a tag on that line.

Only the style of the map matters. A block map with flow-style values, such as `api: { paths: ["src/**"], tests: none }`, is `block`. A new entry can go after it. When a case is not clearly block style, the check reports `flow`, because a wrong `flow` only asks the human to paste.

Alternative considered: detect the style from the js-yaml AST. Rejected: the vendored js-yaml does not expose node styles. A line check is small and enough.

### 3. Validate a scratch file, not stdin

`validate --stdin` is replaced by `validate --file <path>`:

1. The skill writes the YAML to `.bobbin/scan/bobbin.yaml` with the Write tool.
2. It runs `node "${CLAUDE_PLUGIN_ROOT}/scripts/scan.js" validate --file .bobbin/scan/bobbin.yaml`.

Rules for the script:
- The path must be inside `.bobbin/`. Any other path exits 2. This keeps the check away from the real `bobbin.yaml` and from user files.
- `validate --file` makes sure that `.bobbin/.gitignore` exists (`ensureBobbinDir`), so the scratch file never shows in `git status`. This is the only file that the script writes. `.bobbin/` is Bobbin's own scratch folder.
- Files under `.bobbin/` are left out of the tracked-file list. Without that, a standalone scan before `/bobbin:setup` could count the scratch file as an unowned file.
- `--stdin` is removed. The script is an internal helper, not a user CLI, and the skill is its only caller.

Why: the Write tool does not go through the shell check, so braces, quotes and `{id}` placeholders cause no refusal. The call has no heredoc and no pipe, so it is the same in Bash and PowerShell. It still starts with `node`, so `Bash(node:*)` covers it.

Alternatives considered:
- Keep the heredoc and validate a block-style rendering. Rejected: the validated text is not the written text, and `{id}` placeholders still need quotes, for example `"@{id}"`.
- A PowerShell here-string piped to `node`. Rejected: the call no longer starts with `node`, and Windows PowerShell 5.1 can damage non-ASCII characters in piped text.
- A file in the system temp folder. Rejected: the Write tool may ask for permission outside the project, and the path differs per platform.

## Risks / Trade-offs

- [The Edit inserts the blocks in a different way than the validated text] → Step 7 still validates the written file. The skill tells the model to insert exactly the validated blocks at the same place.
- [The scratch file stays in `.bobbin/scan/`] → It is ignored and the next scan overwrites it. Nothing reads it except `validate --file`.
- [The line check misreads an unusual file] → It falls back to `flow`, which only asks the human to paste.

## Manual checks

Run each check as in the headless scan test of 2026-12-20: `claude -p "<prompt>" --plugin-dir <stable copy> --output-format json --allowedTools Skill Read Glob Grep Edit Write "Bash(node:*)" "Bash(git:*)"`. The prompt asks to update `bobbin.yaml` and approves in advance.

1. **Flow-style steps.** Commit a block-style `bobbin.yaml` with a comment line and flow-style steps (`{ name: test, cmd: [...] }`), plus a new project `lib/`. Confirm that `validate --file` runs with no permission denial. Confirm that `git diff bobbin.yaml` shows only the added `lib` block, and that `git status --porcelain` lists nothing under `.bobbin/`.
2. **Flow-style map.** Change the file to `components: { repo: { paths: ["*"], tests: none } }` and add `web/package.json`. Confirm that the skill shows the `web` block to paste and does not edit the file.
3. **Merged error.** Use a block-style file with a workspace package `shared/` owned as `lib`, with `depends_on: [web]`. Add `web/package.json` that depends on `shared`. Confirm that the skill reports the `dependency-cycle` error before it shows the addition, and that `git diff` is empty. Then remove `depends_on: [web]` and run again. Confirm that validation passes and the `web` block has `depends_on: [lib]`.
4. **PowerShell.** On Windows, run check 1 from a session whose primary shell is PowerShell. Confirm the same result.
