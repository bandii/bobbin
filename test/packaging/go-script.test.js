'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { git } = require('../../plugin/lib/git.js');

const SCRIPT = path.resolve(__dirname, '../../plugin/scripts/go.js');

function tempDir(t) {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'go-script-')));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
}

function repoWith(t, names) {
  const repo = tempDir(t);
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  git(['config', 'commit.gpgsign', 'false'], repo);
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), 'components:\n  all:\n    paths: ["**"]\n    tests: none\n');
  for (const n of names) {
    fs.mkdirSync(path.join(repo, 'openspec', 'changes', n), { recursive: true });
    fs.writeFileSync(path.join(repo, 'openspec', 'changes', n, 'proposal.md'), '# p\n');
  }
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  return repo;
}

function run(cwd, args) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, json: r.stdout.trim() ? JSON.parse(r.stdout.trim().split('\n').pop()) : null };
}

test('@guided-flow.script prints one JSON line, exits 0 and changes no file', (t) => {
  const repo = repoWith(t, ['demo']);
  const before = git(['status', '--porcelain'], repo);
  const r = run(repo, ['demo']);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim().split('\n').length, 1);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.found, 'active');
  assert.equal(r.json.step, 'propose');
  assert.equal(git(['status', '--porcelain'], repo), before);
});

test('@guided-flow.script without a name lists every active change', (t) => {
  const repo = repoWith(t, ['one', 'two']);
  const r = run(repo, []);
  assert.equal(r.status, 0);
  assert.deepEqual(r.json.changes.map((c) => c.change), ['one', 'two']);
});

test('@guided-flow.script an unknown change exits 0 with found unknown', (t) => {
  const repo = repoWith(t, []);
  const r = run(repo, ['nope']);
  assert.equal(r.status, 0);
  assert.equal(r.json.found, 'unknown');
});

test('@guided-flow.script bad arguments exit 2 with ok false', (t) => {
  const repo = repoWith(t, ['demo']);
  for (const args of [['../x'], ['--foo'], ['a', 'b']]) {
    const r = run(repo, args);
    assert.equal(r.status, 2, args.join(' '));
    assert.equal(r.json.ok, false);
    assert.equal(typeof r.json.error, 'string');
  }
});

test('@guided-flow.script outside a git repository exits 2', (t) => {
  const r = run(tempDir(t), ['demo']);
  assert.equal(r.status, 2);
  assert.equal(r.json.ok, false);
});
