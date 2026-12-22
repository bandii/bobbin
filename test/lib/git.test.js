'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  git,
  mainCheckout,
  topLevel,
  changedFiles,
  diffFiles,
  addedLines,
  branchExists,
  isMerged
} = require('../../plugin/lib/git.js');
const {samePath} = require('../../plugin/lib/paths.js');

function tempRepo() {
  // .native also expands Windows short names (RUNNER~1 on GitHub), which git expands too.
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-git-')));
  git(['init', '-q', '-b', 'main'], dir);
  git(['config', 'user.email', 't@example.com'], dir);
  git(['config', 'user.name', 't'], dir);
  git(['config', 'commit.gpgsign', 'false'], dir);
  fs.writeFileSync(path.join(dir, 'a.txt'), 'a\n');
  fs.writeFileSync(path.join(dir, 'old.txt'), 'old\n');
  fs.writeFileSync(path.join(dir, '.gitignore'), 'ignored.log\n');
  git(['add', '-A'], dir);
  git(['commit', '-q', '-m', 'init'], dir);
  return dir;
}

test('@hooks mainCheckout is the same from the main checkout and a linked worktree [any-os]', (t) => {
  const repo = tempRepo();
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  const wt = path.join(repo, '.bobbin', 'worktrees', 'demo');
  git(['worktree', 'add', '-q', '-b', 'bobbin-story/demo', wt], repo);
  assert.ok(samePath(mainCheckout(repo), repo));
  assert.ok(samePath(mainCheckout(wt), repo));
  assert.ok(samePath(topLevel(wt), wt));
});

test('@hooks changedFiles lists modified, untracked and renamed files but not ignored ones', (t) => {
  const repo = tempRepo();
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  fs.writeFileSync(path.join(repo, 'a.txt'), 'changed\n');
  fs.mkdirSync(path.join(repo, 'src', 'deep'), {recursive: true});
  fs.writeFileSync(path.join(repo, 'src', 'deep', 'new.js'), 'x\n');
  fs.writeFileSync(path.join(repo, 'ignored.log'), 'x\n');
  git(['mv', 'old.txt', 'renamed.txt'], repo);
  assert.deepEqual(changedFiles(repo).sort(), ['a.txt', 'renamed.txt', 'src/deep/new.js']);
});

test('@epic-test-tags addedLines gives the new lines of an edited file, all lines of an untracked file, none of a deleted one', (t) => {
  const repo = tempRepo();
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  fs.writeFileSync(path.join(repo, 'a.txt'), 'a\nnew one\nnew two\n');
  assert.deepEqual(addedLines(repo, 'a.txt'), ['new one', 'new two']);
  fs.mkdirSync(path.join(repo, 'src'));
  fs.writeFileSync(path.join(repo, 'src', 'fresh.txt'), 'x\r\n++ y\n');
  assert.deepEqual(addedLines(repo, 'src/fresh.txt'), ['x', '++ y']);
  fs.rmSync(path.join(repo, 'old.txt'));
  assert.deepEqual(addedLines(repo, 'old.txt'), []);
  assert.deepEqual(addedLines(repo, 'ignored.log'), []);
});

test('@epic-test-tags addedLines between two refs gives only the lines the commits add', (t) => {
  const repo = tempRepo();
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  const base = git(['rev-parse', 'HEAD'], repo).trim();
  fs.writeFileSync(path.join(repo, 'a.txt'), 'a\nadded\n');
  fs.rmSync(path.join(repo, 'old.txt'));
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'edit'], repo);
  assert.deepEqual(addedLines(repo, 'a.txt', base), ['added']);
  assert.deepEqual(addedLines(repo, 'old.txt', base), []);
  assert.deepEqual(addedLines(repo, 'a.txt', 'HEAD'), []);
  assert.deepEqual(addedLines(repo, 'a.txt'), []);
});

test('@hooks branchExists and isMerged follow the branch history', (t) => {
  const repo = tempRepo();
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  assert.equal(branchExists('bobbin/demo', repo), false);
  git(['checkout', '-q', '-b', 'bobbin/demo'], repo);
  fs.writeFileSync(path.join(repo, 'b.txt'), 'b\n');
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'b'], repo);
  git(['checkout', '-q', 'main'], repo);
  assert.equal(branchExists('bobbin/demo', repo), true);
  assert.equal(isMerged('bobbin/demo', repo), false);
  git(['merge', '-q', '--ff-only', 'bobbin/demo'], repo);
  assert.equal(isMerged('bobbin/demo', repo), true);
});

test('@tiers diffFiles lists committed modify, add, delete and both paths of a move, not uncommitted edits', (t) => {
  const repo = tempRepo();
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  fs.mkdirSync(path.join(repo, 'core'));
  fs.writeFileSync(path.join(repo, 'core', 'moved.txt'), 'moved file content\nline 2\nline 3\n');
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'base'], repo);
  const wt = path.join(repo, '.bobbin', 'worktrees', 'demo.a');
  git(['worktree', 'add', '-q', '-b', 'bobbin-story/demo.a', wt, 'main'], repo);

  fs.writeFileSync(path.join(wt, 'a.txt'), 'changed\n');
  fs.mkdirSync(path.join(wt, 'src'), {recursive: true});
  fs.writeFileSync(path.join(wt, 'src', 'new.js'), 'x\n');
  git(['rm', '-q', 'old.txt'], wt);
  fs.mkdirSync(path.join(wt, 'api'));
  git(['mv', 'core/moved.txt', 'api/moved.txt'], wt);
  git(['add', '-A'], wt);
  git(['commit', '-q', '-m', 'story'], wt);
  fs.writeFileSync(path.join(wt, 'uncommitted.txt'), 'u\n');
  fs.appendFileSync(path.join(wt, 'a.txt'), 'more\n');

  assert.deepEqual(diffFiles(wt, 'main').sort(), ['a.txt', 'api/moved.txt', 'core/moved.txt', 'old.txt', 'src/new.js']);
  assert.deepEqual(diffFiles(wt, 'bobbin-story/demo.a'), []);
});

test('@hooks git errors carry stderr', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-nogit-'));
  try {
    assert.throws(() => git(['rev-parse', '--show-toplevel'], dir), /not a git repository/i);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('@commit-messages a commit-msg hook that prints to stdout reaches the integrate message', (t) => {
  const repo = tempRepo();
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  const S = require('../../plugin/lib/epic-start.js');
  const P = require('../../plugin/lib/epic-prepare.js');
  const M = require('../../plugin/lib/epic-merge.js');
  const node = (c) => [process.execPath, '-e', c];
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), JSON.stringify({
    components: {
      lib: {
        paths: ['src/**', 'test/**'],
        tests: ['test/**'],
        story: [{name: 'unit', cmd: node('0')}],
        component: [{name: 'c', cmd: node('0')}]
      },
      meta: {paths: ['bobbin.yaml', 'openspec/**', '.gitignore', 'a.txt', 'old.txt'], tests: 'none'},
    },
    parallel: {max_workers: 2},
  }));
  fs.mkdirSync(path.join(repo, 'openspec', 'changes', 'demo'), {recursive: true});
  fs.writeFileSync(path.join(repo, 'openspec', 'changes', 'demo', 'tasks.md'),
    ['## 1. One', 'Story: one', 'Paths: src/one/**, test/one/**', 'Acceptance: ok', '', '- [ ] 1.1 first', ''].join('\n'));
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  const st = S.start(repo, 'demo', {});
  assert.equal(st.ok, true, JSON.stringify(st));
  const p = P.prepare(repo, 'demo', 'demo.one');
  assert.equal(p.ok, true);
  fs.mkdirSync(path.join(p.worktree, 'src', 'one'), {recursive: true});
  fs.mkdirSync(path.join(p.worktree, 'test', 'one'), {recursive: true});
  fs.writeFileSync(path.join(p.worktree, 'src', 'one', 'a.js'), 'exports.a = 1;\n');
  fs.writeFileSync(path.join(p.worktree, 'test', 'one', 'a.test.js'), '// demo.one\n');
  const hook = path.join(repo, '.git', 'hooks', 'commit-msg');
  fs.mkdirSync(path.dirname(hook), {recursive: true});
  fs.writeFileSync(hook, '#!/usr/bin/env node\nconsole.log("subject-case");\nprocess.exit(1);\n', {mode: 0o755});

  const r = M.integrate(repo, 'demo', 'demo.one');
  assert.equal(r.ok, false);
  assert.equal(r.stage, 'commit');
  assert.match(r.message, /subject-case/);
  assert.match(changedFiles(p.worktree).join(','), /src\/one\/a\.js/);
});
