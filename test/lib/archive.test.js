'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { git } = require('../../plugin/lib/git.js');
const { parseArchivePrompt, checkArchive, decideArchive } = require('../../plugin/lib/archive.js');

const TWO_STORIES = (tick) => `# Tasks

## 1. Parser
Story: parser
Paths: src/**

- [${tick ? 'x' : ' '}] 1.1 parse

## 2. Docs
Story: docs
Paths: docs/**

- [x] 2.1 write
`;

function repoWith(changes) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-arch-')));
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  git(['config', 'commit.gpgsign', 'false'], repo);
  for (const [name, tasks] of Object.entries(changes)) {
    const dir = path.join(repo, 'openspec', 'changes', name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'proposal.md'), '# p\n');
    if (tasks !== null) fs.writeFileSync(path.join(dir, 'tasks.md'), tasks);
  }
  fs.mkdirSync(path.join(repo, 'openspec', 'changes', 'archive'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.gitignore'), '.bobbin/\n');
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  return repo;
}

function epicWithCommit(repo, change) {
  git(['branch', `bobbin/${change}`], repo);
  const wt = path.join(os.tmpdir(), `bobbin-arch-epic-${process.pid}-${Date.now()}`);
  git(['worktree', 'add', '-q', wt, `bobbin/${change}`], repo);
  fs.writeFileSync(path.join(wt, 'work.txt'), 'work\n');
  git(['add', '-A'], wt);
  git(['commit', '-q', '-m', 'story'], wt);
  git(['worktree', 'remove', '--force', wt], repo);
}

const cleanup = (t, repo) => t.after(() => fs.rmSync(repo, { recursive: true, force: true }));

test('@hooks.archive-gate parseArchivePrompt recognizes the archive entry points', () => {
  assert.deepEqual(parseArchivePrompt('/openspec-archive-change add-upload'), { change: 'add-upload', command: '/openspec-archive-change' });
  assert.deepEqual(parseArchivePrompt('  /opsx:archive demo  please'), { change: 'demo', command: '/opsx:archive' });
  assert.deepEqual(parseArchivePrompt('/opsx-archive'), { change: null, command: '/opsx-archive' });
  assert.deepEqual(parseArchivePrompt('/openspec-archive-change'), { change: null, command: '/openspec-archive-change' });
  assert.equal(parseArchivePrompt('hello'), null);
  assert.equal(parseArchivePrompt('please run /openspec-archive-change demo'), null);
  assert.equal(parseArchivePrompt('/openspec-archive-changes demo'), null);
  assert.equal(parseArchivePrompt(undefined), null);
});

test('@hooks.archive-gate Unmerged epic branch blocks with the merge-or-delete message', (t) => {
  const repo = repoWith({ demo: TWO_STORIES(true) });
  cleanup(t, repo);
  epicWithCommit(repo, 'demo');
  const r = decideArchive('/openspec-archive-change demo', repo);
  assert.equal(r.block, true);
  assert.match(r.reason, /branch bobbin\/demo is not merged/);
  assert.match(r.reason, /git branch -D bobbin\/demo/);
  assert.match(r.reason, /git worktree remove \.bobbin\/epics\/demo/);
});

test('@hooks.archive-gate Running story: an existing story worktree blocks and is named', (t) => {
  const repo = repoWith({ demo: TWO_STORIES(true) });
  cleanup(t, repo);
  fs.mkdirSync(path.join(repo, '.bobbin', 'worktrees', 'demo.parser'), { recursive: true });
  assert.match(checkArchive(repo, 'demo').join('\n'), /story demo\.parser still has a worktree/);
});

test('@hooks.archive-gate Unticked story blocks and is named', (t) => {
  const repo = repoWith({ demo: TWO_STORIES(false) });
  cleanup(t, repo);
  const problems = checkArchive(repo, 'demo');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /story demo\.parser has unticked tasks/);
});

test('@hooks.archive-gate Finished run: merged epic and all ticked passes', (t) => {
  const repo = repoWith({ demo: TWO_STORIES(true) });
  cleanup(t, repo);
  epicWithCommit(repo, 'demo');
  git(['merge', '-q', '--ff-only', 'bobbin/demo'], repo);
  assert.deepEqual(decideArchive('/openspec-archive-change demo', repo), { allow: true });
});

test('@gate-and-tier-rules.archive No Bobbin stories: groups without Paths block and point to /bobbin:go', (t) => {
  const repo = repoWith({ plain: '# Tasks\n\n## 1. Work\n\n- [x] 1.1 do it\n' });
  cleanup(t, repo);
  const r = decideArchive('/openspec-archive-change plain', repo);
  assert.equal(r.block, true);
  assert.match(r.reason, /does not have valid Bobbin stories/);
  assert.match(r.reason, /no "Paths:" line/);
  assert.match(r.reason, /\/bobbin:go plain/);
});

test('@gate-and-tier-rules.archive No tasks.md: blocked as not planned yet', (t) => {
  const repo = repoWith({ draft: null });
  cleanup(t, repo);
  const r = decideArchive('/openspec-archive-change draft', repo);
  assert.equal(r.block, true);
  assert.match(r.reason, /has no tasks\.md, so it is not planned yet; run \/bobbin:go draft/);
});

test('@gate-and-tier-rules.archive Leftover fix story: its worktree blocks and is named', (t) => {
  const repo = repoWith({ demo: TWO_STORIES(true) });
  cleanup(t, repo);
  fs.mkdirSync(path.join(repo, '.bobbin', 'worktrees', 'demo.fix-1'), { recursive: true });
  const r = decideArchive('/openspec-archive-change demo', repo);
  assert.equal(r.block, true);
  assert.match(r.reason, /story demo\.fix-1 still has a worktree/);
});

test('@gate-and-tier-rules.archive a worktree of another change with the same prefix does not count', (t) => {
  const repo = repoWith({ add: '## 1. A\nPaths: src/**\n\n- [x] 1.1 x\n' });
  cleanup(t, repo);
  fs.mkdirSync(path.join(repo, '.bobbin', 'worktrees', 'add-upload.parser'), { recursive: true });
  assert.deepEqual(checkArchive(repo, 'add'), []);
  fs.mkdirSync(path.join(repo, '.bobbin', 'worktrees', 'add'), { recursive: true });
  assert.match(checkArchive(repo, 'add').join('\n'), /story add still has a worktree/);
});

test('@gate-and-tier-rules.archive Finished without an epic branch: all ticked passes', (t) => {
  const repo = repoWith({ demo: TWO_STORIES(true) });
  cleanup(t, repo);
  assert.deepEqual(decideArchive('/openspec-archive-change demo', repo), { allow: true });
});

test('@hooks.archive-gate Single-story change with Paths but no Story line is checked', (t) => {
  const repo = repoWith({ 'fix-login': '# Tasks\n\n## 1. Fix\nPaths: src/**\n\n- [ ] 1.1 fix\n' });
  cleanup(t, repo);
  const r = decideArchive('/openspec-archive-change fix-login', repo);
  assert.equal(r.block, true);
  assert.match(r.reason, /story fix-login has unticked tasks/);
});

test('@gate-and-tier-rules.archive No name, one unfinished run: the only active change is checked', (t) => {
  const repo = repoWith({ 'add-upload': TWO_STORIES(true) });
  cleanup(t, repo);
  epicWithCommit(repo, 'add-upload');
  const r = decideArchive('/openspec-archive-change', repo);
  assert.equal(r.block, true);
  assert.deepEqual(r, decideArchive('/openspec-archive-change add-upload', repo));
  assert.match(r.reason, /branch bobbin\/add-upload is not merged/);
});

test('@gate-and-tier-rules.archive No name, nothing unfinished: the only active change is finished', (t) => {
  const repo = repoWith({ done: TWO_STORIES(true) });
  cleanup(t, repo);
  assert.deepEqual(decideArchive('/opsx:archive', repo), { allow: true });
});

test('@gate-and-tier-rules.archive No name, several active changes: blocked, listed, with the typed command', (t) => {
  const repo = repoWith({ done: TWO_STORIES(true), other: TWO_STORIES(true) });
  cleanup(t, repo);
  const r = decideArchive('/opsx:archive', repo);
  assert.equal(r.block, true);
  assert.match(r.reason, /- done\n- other/);
  assert.match(r.reason, /\/opsx:archive <change>/);
});

test('@gate-and-tier-rules.archive No name, no active change: passes', (t) => {
  const repo = repoWith({});
  cleanup(t, repo);
  assert.deepEqual(decideArchive('/openspec-archive-change', repo), { allow: true });
});

test('@hooks.archive-gate errors: a missing change and no repository throw; a missing tasks.md is a problem', (t) => {
  const repo = repoWith({ notasks: null });
  cleanup(t, repo);
  assert.throws(() => checkArchive(repo, 'nope'), /change "nope" not found/);
  assert.match(checkArchive(repo, 'notasks').join('\n'), /no tasks\.md/);
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-arch-out-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  assert.throws(() => decideArchive('/openspec-archive-change demo', outside), /not a git repository/i);
  assert.deepEqual(decideArchive('hello', outside), { allow: true });
});
