# Tasks

## 1. Scan script: validate a file, report the components style
Story: script
Paths: plugin/lib/scan.js, plugin/scripts/scan.js, test/lib/scan.test.js, test/packaging/scan.test.js
Acceptance: `scan.js validate --file <path inside .bobbin/>` checks that file, `--stdin` is gone, and `detect` prints `existing.componentsStyle` (design decisions 2 and 3); the other scan tests still pass

- [ ] 1.1 Add `componentsStyle(text)` to `plugin/lib/scan.js` and export it. It returns `block` only for a top-level `components:` line with nothing after the colon except an optional `# comment`. It returns `flow` in every other case, including a missing `components:` line. Add `componentsStyle` to the `existing` shape in the header comment of the file.

  Verify with tests in `test/lib/scan.test.js`, named `@scan-merged-validate.script ...`:
  - `components:\n  api:\n    paths: ["src/**"]\n` is `block`;
  - `components:   # mine\n  api: { paths: ["src/**"], tests: none }\n` is `block` (flow-style values in a block map);
  - `components: { api: { paths: ["src/**"], tests: none } }` is `flow`;
  - `components: &c` and `components: !!map`, each followed by an indented entry, are `flow`;
  - a file with only an indented `  components:` line is `flow`;
  - CRLF line ends give the same results;
  - with an existing config `{ components: { lib: { paths: ['shared/**'], tests: 'none' }, repo: { paths: ['*'], tests: 'none' } } }` and workspace packages `web` and `shared` (`web` depends on `shared`), `existing.newComponents[0].component.depends_on` equals `['lib']`.
- [ ] 1.2 In `plugin/scripts/scan.js`:
  - Make `detect` read the raw text of `bobbin.yaml` when the file exists, and add `componentsStyle` to `existing`. Leave `existing` as `null` when there is no file.
  - Replace `validate --stdin` with `validate --file <path>`. The path is relative to the repo root and must resolve inside `.bobbin/`; any other path exits 2 with `{ ok: false, error }`. A missing file exits 2.
  - In `validate --file`, call `ensureBobbinDir` from `plugin/lib/bobbin-dir.js` before reading.
  - Leave paths under `.bobbin/` out of the tracked-file list for both forms of `validate`.
  - Update the header comment: the usage line, and that `validate --file` may create `.bobbin/.gitignore`.

  Verify with tests in `test/packaging/scan.test.js` that start the script with `process.execPath` in a temp git repo:
  - Rename the test `@scan.script Proposal validated from stdin: ...` to `@scan.script Proposal validated from a file: unowned file exits 1 and nothing is written`. Write the YAML to `.bobbin/scan/bobbin.yaml` and use `--file`. Keep its assertions, and also assert that `bobbin.yaml` in the root does not exist.
  - New tests named `@scan-merged-validate.script ...`:
    - `--file .bobbin/scan/bobbin.yaml` with flow-style steps (`{ name: test, cmd: ["npm", "test", "--", "-t", "@{id}"] }`) and full ownership exits 0;
    - after `validate --file`, `git check-ignore .bobbin/scan/bobbin.yaml` succeeds and `git status --porcelain` lists nothing under `.bobbin/`;
    - `--file bobbin.yaml`, `--file ../x.yaml` and `--file .bobbin/../bobbin.yaml` exit 2;
    - `--stdin` exits 2 as an unknown option;
    - a block-style `bobbin.yaml` gives `existing.componentsStyle: "block"`, a flow-style one gives `"flow"`, and `git status --porcelain` is the same before and after `detect`.

## 2. Skill and docs use the merged check and the reported style
Story: skill
Depends: script
Paths: plugin/skills/bobbin-scan/SKILL.md, test/packaging/scan-skill.test.js, docs/design.md
Acceptance: the skill validates the merged text through `validate --file` before it shows an addition to an existing file, and decides flow style from `existing.componentsStyle` (design decisions 1 to 3); docs/design.md §5.2 matches

- [ ] 2.1 Change `plugin/skills/bobbin-scan/SKILL.md`:
  - Script calls: replace the `validate --stdin` heredoc with two steps. Write the YAML to `.bobbin/scan/bobbin.yaml` with the Write tool. Then run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scan.js" validate --file .bobbin/scan/bobbin.yaml`.
  - Step 1: when `existing.componentsStyle` is `flow`, say so at once. The skill still asks the questions and validates, but in "Writing the file" it shows the blocks to paste.
  - Step 4: for a new file, validate the whole proposal. For an existing file, read `bobbin.yaml`, insert the new component blocks at the end of the `components:` map, and validate that merged text. Errors from the merged text are real. Fix the blocks or ask the human.
  - Writing the file: replace the check by eye with the value of `existing.componentsStyle`. Insert exactly the validated blocks at the same place. Keep the `validate` after the write as it is.

  Verify with tests in `test/packaging/scan-skill.test.js`:
  - Replace `@scan.skill validate --stdin uses a quoted heredoc` with `@scan-merged-validate.skill validate uses a scratch file`: the text names `.bobbin/scan/bobbin.yaml`, the Write tool and `validate --file`, and has no `--stdin` and no `<<'EOF'`.
  - New tests named `@scan-merged-validate.skill ...`: the text names `componentsStyle` with both values `block` and `flow`; the step-4 text says "merged".
  - The other `@scan.skill` tests still pass unchanged.
- [ ] 2.2 Update `docs/design.md`:
  - §5.2 "Script subcommands": `validate --file` with the `.bobbin/` rule, and `existing.componentsStyle` in the `detect` output.
  - §5.2 "Updates are text-only": the merged-text check before the review, and the flow-style decision from `componentsStyle`.
  - The headless scan test note on the refused heredoc: keep the observation and replace the "Open:" sentence with one line that says this change solved it with `validate --file`.

  Verify by reading the changed lines against design decisions 1 to 3, and with `grep -n "validate --stdin" docs/design.md`, which finds only the historical observation.
