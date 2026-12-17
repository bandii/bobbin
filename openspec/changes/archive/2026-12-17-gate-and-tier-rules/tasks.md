# Tasks

## 1. Config: tests required, no full interval
Story: config
Paths: plugin/lib/validate-config.js, test/lib/**, test/packaging/**, test/fixtures/**, bobbin.yaml, docs/design.md, docs/quick-start.md, docs/ideas/user-agents.md
Acceptance: a component without `tests` fails validation with a message offering globs or `tests: none`; `tests: none` validates; `full_every_merges` only warns

- [x] 1.1 In `plugin/lib/validate-config.js`:
  - accept `tests` as a non-empty glob list or `none`;
  - report a missing or empty `tests` as `missing-tests` with the message from design.md;
  - give `tests: []` plus `noTests: true` for `none`;
  - remove `full_every_merges` from the defaults and the known `parallel` keys.

  Verify with `test/lib/validate-config.test.js` (`@gate-and-tier-rules.config ...`): tests left out, `tests: []`, `tests: none`, and `parallel.full_every_merges` giving an unknown-key warning. Update any other test or fixture config that lacks `tests`, so `node --test` passes.
- [x] 1.2 Add `tests: none` to the `openspec` and `repo` components in Bobbin's own `bobbin.yaml` and to the docs component in `test/fixtures/config/bobbin.yaml`, and drop `full_every_merges` from the fixture. Verify that `checkConfig` on the repo root reports no errors.
- [x] 1.3 Update the docs:
  - `docs/design.md` §5: the example gets `tests: none` on `repo`; the defaults line loses `full_every_merges`; a sentence explains `tests` is required.
  - `docs/design.md` §8 step 4, §9 tier 3 row and §10: `full` (integration, UI, end-to-end) runs after every merge, and nothing merges and no worker starts while it runs.
  - `docs/design.md` §18: drop `full_every_merges` from the placeholder list.
  - `docs/quick-start.md`: the same example changes.

  Verify that `grep full_every_merges docs/` finds nothing.
- [x] 1.4 Write `docs/ideas/user-agents.md` in the format of `docs/ideas/external-trackers.md`: a parked idea for user-defined agents in Bobbin, for example a docs writer for `tests: none` components with its own checks. Link it under "Parked ideas" in `docs/design.md` §18. Verify the link resolves.

## 2. Reserved story keys
Story: story-keys
Paths: plugin/lib/validate-stories.js, test/lib/validate-stories.test.js
Acceptance: `Story: fix-1` fails validation with `reserved-key`; `Story: fixes` and `Story: fix-login` pass

- [x] 2.1 Add the `reserved-key` error for keys matching `^fix-\d+$` to `plugin/lib/validate-stories.js`, with the message from design.md. Verify with `test/lib/validate-stories.test.js` (`@gate-and-tier-rules.story-keys ...`): `fix-1` fails, `fix-login` and `fixes` pass. A single-story change named `fix-1` needs no key, so it stays valid.

## 3. verify-gate follows `tests: none`
Story: gate
Paths: plugin/lib/gate.js, test/lib/gate.test.js, test/packaging/verify-gate.test.js, docs/design.md
Depends: config
Acceptance: a story in a `tests: none` component with a passing story step finishes without a tagged test; a story touching `tests: none` and a tested component still needs a tagged test

- [x] 3.1 In `plugin/lib/gate.js`, skip the zero-test guard when no owning component has `tests` globs, and remove the "no component of this story has `tests` globs" message. Verify with `test/lib/gate.test.js` (`@gate-and-tier-rules.gate ...`) covering these verify-gate scenarios:
  - "Component without tests"
  - "Mixed components"
  - "Docs-only story"
  - "Dependent component not run"
  - "Worker ignores the final instruction": the exhausted counter allows a `done`, the file stays, and no steps run
  - "Format problem counts"
- [x] 3.2 Update `docs/design.md` §9 "What the gate checks": the docs-only rule becomes `tests: none`; state that the gate runs only owning components and that its used-up verdict is final for the conductor. Verify that `node --test test/lib/gate.test.js test/packaging/verify-gate.test.js` passes.

## 4. worker-guard allow-list
Story: guard
Paths: plugin/lib/git-command.js, plugin/hooks/worker-guard.js, test/lib/git-command.test.js, test/packaging/worker-guard.test.js, plugin/agents/bobbin-worker.md, test/packaging/worker.test.js, README.md, docs/design.md
Acceptance: `git status`, `git -C <wt> diff`, `git checkout -- a.js`, `git branch --show-current` and `git --version` pass; `git commit`, `git branch x`, `git symbolic-ref HEAD refs/heads/main`, `git fetch`, `git -c core.pager=less log` and `git $CMD` are blocked

- [x] 4.1 Replace `BLOCKED` with `ALLOWED` in `plugin/lib/git-command.js`, and rewrite `checkGit` per design.md: blocked global options, no subcommand allowed, an unreadable subcommand blocked, the `checkout` and `branch` rules, everything else not allowed blocked. Verify with `test/lib/git-command.test.js` (`@gate-and-tier-rules.guard ...`) covering every worker-guard scenario in the delta spec, plus the existing tokenizer cases (heredoc, `echo $(git rev-parse HEAD)` allowed, `xargs git tag` blocked).
- [x] 4.2 Update the block message in `plugin/hooks/worker-guard.js` to name the allowed read-only commands, and add one sentence to `plugin/agents/bobbin-worker.md` that only read-only git and `git restore` are allowed. Verify with `test/packaging/worker-guard.test.js` (a worker's `git fetch` exits 2, its `git log` exits 0) and with `test/packaging/worker.test.js`.
- [x] 4.3 Update the `worker-guard` paragraph in `README.md` and the `worker-guard` row in `docs/design.md` §7 to describe the allow-list. Verify that both name `restore` and say that every other git command is blocked.

## 5. archive-gate: every change is Bobbin's
Story: archive
Paths: plugin/lib/archive.js, plugin/hooks/archive-gate.js, test/lib/archive.test.js, test/packaging/archive-gate.test.js, README.md, docs/design.md
Acceptance: in a temp repo, a change without `tasks.md`, one without `Paths:` lines, and one with a leftover `.bobbin/worktrees/<change>.fix-1` are each blocked; a finished change with no epic branch passes; `/opsx:archive` with two active changes is blocked and suggests `/opsx:archive <change>`

- [x] 5.1 Change `checkArchive` in `plugin/lib/archive.js` per design.md:
  - a missing `tasks.md` is a problem;
  - story format errors from `validateStories(parsed, { components: null })` are listed;
  - leftover worktrees named `<change>` or `<change>.*` are found;
  - the new squash hint;
  - no "unmanaged" pass.

  Verify with `test/lib/archive.test.js` (`@gate-and-tier-rules.archive ...`) covering every archive-gate scenario in the delta spec, including "Leftover fix story", "No tasks.md", "No Bobbin stories" and "Finished without an epic branch", plus `add` not matching a worktree `add-upload.parser`.
- [x] 5.2 Change `decideArchive` and `parseArchivePrompt` to apply the no-name rules (none active → allow, one → check it, several → block and list them with the typed command). Verify with unit tests for the three "No name" scenarios, and with `test/packaging/archive-gate.test.js`: the old "unmanaged → exit 0" case becomes "no stories → exit 2".
- [x] 5.3 Update the `archive-gate` text in `README.md` and the row in `docs/design.md` §7: every change needs stories, leftover fix-story worktrees block, and the squash hint. Verify that both match the delta spec's "Block archive of unfinished runs".

## 6. Integration check
Story: integration
Paths: test/lib/**, test/packaging/**, README.md
Depends: config, story-keys, gate, guard, archive

- [x] 6.1 Run `node --test` from the repo root. Verify that every test passes, and that `openspec validate gate-and-tier-rules --strict` reports the change valid.
- [x] 6.2 In a scratch repo with a stable copy of `plugin/` and a `bobbin.yaml` with one tested and one `tests: none` component, run `claude -p --plugin-dir <copy>`:
  - start `bobbin:bobbin-worker` for a story in the `tests: none` component;
  - ask the worker to try `git fetch` and `git branch tmp`.

  Verify from the transcript that both git calls were blocked by worker-guard and that the gate let a `done` through without a tagged test.
- [x] 6.3 In the same scratch repo, create a change folder with only `proposal.md` and run `claude -p --plugin-dir <copy> "/openspec-archive-change <change>"`. Verify that the prompt is blocked with "not planned yet" and that nothing moves to `openspec/changes/archive/`.

**Workflow follow-up** (not tracked):
- The conductor change builds the full run after every merge, the pause during a full run, and the reading of exhausted gate count files, as these specs describe.
- Archive this change after review with `/openspec-archive-change gate-and-tier-rules`.
