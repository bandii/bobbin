'use strict';
// archive-gate end to end: the hook script with real prompts against a temp repository.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { git } = require('../../plugin/lib/git.js');

const SCRIPT = path.join(__dirname, '..', '..', 'plugin', 'hooks', 'archive-gate.js');

function setup() {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-ag-')));
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  git(['config', 'commit.gpgsign', 'false'], repo);
  const add = (name, tasks) => {
    const dir = path.join(repo, 'openspec', 'changes', name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'tasks.md'), tasks);
  };
  add('blocked', '## 1. A\nStory: a\nPaths: src/**\n\n- [ ] 1.1 x\n');
  add('finished', '## 1. A\nStory: a\nPaths: src/**\n\n- [x] 1.1 x\n');
  add('plain', '## 1. A\n\n- [ ] 1.1 x\n');
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  return repo;
}

const run = (prompt, cwd) => spawnSync(process.execPath, [SCRIPT], {
  input: JSON.stringify({ session_id: 's', hook_event_name: 'UserPromptSubmit', cwd, prompt }),
  encoding: 'utf8',
});

test('@hooks.archive-gate blocked, finished and story-less changes', (t) => {
  const repo = setup();
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  let r = run('/openspec-archive-change blocked', repo);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /story blocked\.a has unticked tasks/);
  r = run('/openspec-archive-change finished', repo);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  // gate-and-tier-rules: every change is Bobbin's, so a change without stories is blocked
  r = run('/openspec-archive-change plain', repo);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /does not have valid Bobbin stories/);
});

test('@hooks.archive-gate an archive prompt outside a git repository blocks with the error', (t) => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-ag-out-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  const r = run('/openspec-archive-change demo', outside);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /archive-gate could not check the change/);
  assert.match(r.stderr, /not a git repository/i);
});

test('@hooks.archive-gate ordinary prompts pass, even outside a repository', (t) => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-ag-out-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  const r = run('please explain the archive gate', outside);
  assert.equal(r.status, 0);
  assert.equal(r.stderr, '');
});
