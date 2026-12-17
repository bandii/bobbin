'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { git, mainCheckout, topLevel, changedFiles, branchExists, isMerged } = require('../../plugin/lib/git.js');
const { samePath } = require('../../plugin/lib/paths.js');

function tempRepo() {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-git-')));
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

test('@hooks.runner mainCheckout is the same from the main checkout and a linked worktree', (t) => {
  const repo = tempRepo();
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const wt = path.join(repo, '.bobbin', 'worktrees', 'demo');
  git(['worktree', 'add', '-q', '-b', 'bobbin-story/demo', wt], repo);
  assert.ok(samePath(mainCheckout(repo), repo));
  assert.ok(samePath(mainCheckout(wt), repo));
  assert.ok(samePath(topLevel(wt), wt));
});

test('@hooks.runner changedFiles lists modified, untracked and renamed files but not ignored ones', (t) => {
  const repo = tempRepo();
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.writeFileSync(path.join(repo, 'a.txt'), 'changed\n');
  fs.mkdirSync(path.join(repo, 'src', 'deep'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'src', 'deep', 'new.js'), 'x\n');
  fs.writeFileSync(path.join(repo, 'ignored.log'), 'x\n');
  git(['mv', 'old.txt', 'renamed.txt'], repo);
  assert.deepEqual(changedFiles(repo).sort(), ['a.txt', 'renamed.txt', 'src/deep/new.js']);
});

test('@hooks.runner branchExists and isMerged follow the branch history', (t) => {
  const repo = tempRepo();
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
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

test('@hooks.runner git errors carry stderr', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-nogit-'));
  try {
    assert.throws(() => git(['rev-parse', '--show-toplevel'], dir), /not a git repository/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
