'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { ensureBobbinDir } = require('../../plugin/lib/bobbin-dir.js');

function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

test('.bobbin ignores itself and a second call changes nothing', () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-dir-'));
  try {
    git(repo, 'init', '-q');
    const gate = ensureBobbinDir(repo, 'gate');
    fs.writeFileSync(path.join(gate, 'agent-1.json'), '{"failed":1}');
    const ignore = path.join(repo, '.bobbin', '.gitignore');
    assert.equal(fs.readFileSync(ignore, 'utf8').trim(), '*');
    assert.equal(git(repo, 'status', '--porcelain', '--untracked-files=all'), '');

    const before = fs.statSync(ignore).mtimeMs;
    ensureBobbinDir(repo, 'gate');
    ensureBobbinDir(repo);
    assert.equal(fs.statSync(ignore).mtimeMs, before);
    assert.equal(fs.readFileSync(path.join(gate, 'agent-1.json'), 'utf8'), '{"failed":1}');
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('an existing .gitignore in .bobbin is left alone', () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-dir-'));
  try {
    fs.mkdirSync(path.join(repo, '.bobbin'));
    fs.writeFileSync(path.join(repo, '.bobbin', '.gitignore'), '*\n# custom\n');
    ensureBobbinDir(repo, 'worktrees');
    assert.equal(fs.readFileSync(path.join(repo, '.bobbin', '.gitignore'), 'utf8'), '*\n# custom\n');
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});
