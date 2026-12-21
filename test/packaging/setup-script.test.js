'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { git } = require('../../plugin/lib/git.js');

const SCRIPT = path.resolve(__dirname, '../../plugin/scripts/setup.js');

function tempDir(t) {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'setup-script-')));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
}

function repoWith(t) {
  const repo = tempDir(t);
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  git(['config', 'commit.gpgsign', 'false'], repo);
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), 'components:\n  all:\n    paths: ["**"]\n    tests: none\n');
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  return repo;
}

function run(cwd, args) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, json: r.stdout.trim() ? JSON.parse(r.stdout.trim().split('\n').pop()) : null };
}

test('@setup-command.script check prints one JSON line and changes no file', (t) => {
  const repo = repoWith(t);
  const before = git(['status', '--porcelain'], repo);
  const r = run(repo, ['check']);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim().split('\n').length, 1);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.mcp, null);
  assert.equal(git(['status', '--porcelain'], repo), before);
});

test('@setup-command.script check --servers compares with the mcp list', (t) => {
  const repo = repoWith(t);
  assert.deepEqual(run(repo, ['check', '--servers', 'a,b']).json.mcp, { missing: [], unlisted: ['a', 'b'], none: false });
  assert.equal(run(repo, ['check', '--servers', '']).json.mcp.none, true);
  assert.equal(run(repo, ['check', '--servers=']).json.mcp.none, true);
});

test('@setup-command.script prepare makes .bobbin/worktrees ignored', (t) => {
  const repo = repoWith(t);
  const r = run(repo, ['prepare']);
  assert.equal(r.status, 0);
  assert.equal(r.json.created, true);
  git(['check-ignore', '-q', '.bobbin/worktrees'], repo);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

test('@setup-command.script bad arguments exit 2 with ok false', (t) => {
  const repo = repoWith(t);
  for (const args of [['check', '--servers', '../x'], ['check', '--foo'], ['wipe'], [], ['prepare', '--servers', 'a']]) {
    const r = run(repo, args);
    assert.equal(r.status, 2, args.join(' '));
    assert.equal(r.json.ok, false);
    assert.equal(typeof r.json.error, 'string');
  }
});

test('@setup-command.script outside a git repository exits 2', (t) => {
  const r = run(tempDir(t), ['check']);
  assert.equal(r.status, 2);
  assert.equal(r.json.ok, false);
});
