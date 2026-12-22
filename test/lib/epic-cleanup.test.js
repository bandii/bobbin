'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {git} = require('../../plugin/lib/git.js');
const S = require('../../plugin/lib/epic-start.js');
const {cleanup} = require('../../plugin/lib/epic-cleanup.js');

const YAML = `components:
  app:
    paths: ["src/**"]
    tests: none
  meta:
    paths: ["bobbin.yaml", "openspec/**"]
    tests: none
`;

const tasks = (mark) => ['one', 'two'].map((k) => `## ${k}\nStory: ${k}\nPaths: src/${k}/**\nAcceptance: ok\n\n- [${mark}] 1.1 do ${k}\n`).join('\n');

// A repo with a started epic for change "demo". mark: ' ' (unticked) or 'x' (ticked).
function tempEpic(mark = 'x') {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'epic-cleanup-')));
  const g = (a) => git(a, dir);
  g(['init', '-q']);
  g(['config', 'user.name', 'T']);
  g(['config', 'user.email', 't@example.com']);
  g(['config', 'commit.gpgsign', 'false']);
  fs.mkdirSync(path.join(dir, 'openspec/changes/demo'), {recursive: true});
  fs.mkdirSync(path.join(dir, 'src'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'bobbin.yaml'), YAML);
  fs.writeFileSync(path.join(dir, 'src/x.txt'), 'x\n');
  fs.writeFileSync(path.join(dir, 'openspec/changes/demo/tasks.md'), tasks(mark));
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'init']);
  const r = S.start(dir, 'demo', {});
  assert.equal(r.ok, true, JSON.stringify(r));
  return dir;
}

const rm = (dir) => {
  try {
    fs.rmSync(dir, {recursive: true, force: true});
  } catch { /* best effort */
  }
};

function gateFile(dir, name, data) {
  const d = path.join(dir, '.bobbin', 'gate');
  fs.mkdirSync(d, {recursive: true});
  fs.writeFileSync(path.join(d, name), JSON.stringify(data));
}

function epicCommit(dir, file, text) {
  const epic = path.join(dir, '.bobbin', 'epics', 'demo');
  fs.writeFileSync(path.join(epic, file), text);
  git(['add', '-A'], epic);
  git(['commit', '-q', '-m', `add ${file}`], epic);
}

const worktreeCount = (dir) => git(['worktree', 'list', '--porcelain'], dir).split('\n').filter((l) => l.startsWith('worktree ')).length;
const snapshot = (dir) => [
  git(['worktree', 'list'], dir), git(['branch', '--list'], dir),
  fs.existsSync(path.join(dir, '.bobbin/gate')) ? fs.readdirSync(path.join(dir, '.bobbin/gate')).join(',') : '',
].join('\n---\n');

test('@epic-execution @go-asks-instead-of-stopping merged epic is removed with its gate files', (t) => {
  const dir = tempEpic('x');
  t.after(() => rm(dir));
  gateFile(dir, 'a.json', {story: 'demo.one', failures: 1});
  gateFile(dir, 'b.json', {story: 'other.one', failures: 1});
  const r = cleanup(dir, 'demo', {});
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.epic, 'merged');
  assert.deepEqual(r.needsForce, []);
  assert.deepEqual(r.removed.gateFiles, ['a.json']);
  assert.equal(fs.existsSync(S.epicPath(dir, 'demo')), false);
  assert.equal(git(['branch', '--list', 'bobbin/demo'], dir).trim(), '');
  assert.equal(worktreeCount(dir), 1);
  assert.deepEqual(fs.readdirSync(path.join(dir, '.bobbin/gate')), ['b.json']);
});

test('@epic-execution @go-asks-instead-of-stopping a squash-merged epic is unmerged and kept', (t) => {
  const dir = tempEpic('x');
  t.after(() => rm(dir));
  epicCommit(dir, 'src/new.txt', 'new\n');
  git(['merge', '--squash', 'bobbin/demo'], dir);
  git(['commit', '-q', '-m', 'squash'], dir);
  const before = snapshot(dir);
  const r = cleanup(dir, 'demo', {});
  assert.equal(r.epic, 'unmerged');
  assert.deepEqual(r.lost, []);
  assert.ok(r.needsForce.some((n) => n.code === 'epic-unmerged'));
  assert.equal(snapshot(dir), before);
});

test('@epic-execution @go-asks-instead-of-stopping @lessons-learned unmerged epic lists the lost files and removes nothing', (t) => {
  const dir = tempEpic('x');
  t.after(() => rm(dir));
  epicCommit(dir, 'src/new.txt', 'new\n');
  const before = snapshot(dir);
  const r = cleanup(dir, 'demo', {});
  assert.equal(r.epic, 'unmerged');
  assert.deepEqual(r.lost, ['src/new.txt']);
  assert.equal(r.needsForce.length, 1);
  assert.deepEqual(r.removed, {worktrees: [], branches: [], gateFiles: [], lessons: []});
  assert.equal(snapshot(dir), before);
});

test('@epic-execution @go-asks-instead-of-stopping a leftover story worktree is named and blocks removal', (t) => {
  const dir = tempEpic('x');
  t.after(() => rm(dir));
  git(['worktree', 'add', '-b', 'bobbin-story/demo.one', path.join(dir, '.bobbin/worktrees/demo.one'), 'bobbin/demo'], dir);
  const before = snapshot(dir);
  const r = cleanup(dir, 'demo', {});
  assert.ok(r.needsForce.some((n) => n.code === 'story-worktree' && n.story === 'demo.one'));
  assert.equal(snapshot(dir), before);
});

test('@epic-execution @go-asks-instead-of-stopping a run in progress reports the unticked tasks', (t) => {
  const dir = tempEpic(' ');
  t.after(() => rm(dir));
  assert.equal(git(['rev-parse', 'bobbin/demo'], dir), git(['rev-parse', 'HEAD'], dir));
  const before = snapshot(dir);
  const r = cleanup(dir, 'demo', {});
  assert.equal(r.epic, 'merged');
  const n = r.needsForce.find((x) => x.code === 'unticked-tasks');
  assert.ok(n);
  assert.equal(n.tasks.length, 2);
  assert.equal(snapshot(dir), before);
});

test('@epic-execution @go-asks-instead-of-stopping --force removes a dirty story worktree and an unmerged epic', (t) => {
  const dir = tempEpic('x');
  t.after(() => rm(dir));
  epicCommit(dir, 'src/new.txt', 'new\n');
  const wt = path.join(dir, '.bobbin/worktrees/demo.one');
  git(['worktree', 'add', '-b', 'bobbin-story/demo.one', wt, 'bobbin/demo'], dir);
  fs.writeFileSync(path.join(wt, 'src/dirty.txt'), 'dirty\n');
  gateFile(dir, 'a.json', {story: 'demo.one'});
  const r = cleanup(dir, 'demo', {force: true});
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.needsForce.length >= 2);
  assert.equal(r.removed.worktrees.length, 2);
  assert.deepEqual(r.removed.branches.sort(), ['bobbin-story/demo.one', 'bobbin/demo']);
  assert.equal(worktreeCount(dir), 1);
  assert.equal(git(['branch', '--list', 'bobbin*'], dir).trim(), '');
  assert.equal(fs.existsSync(wt), false);
  assert.deepEqual(fs.readdirSync(path.join(dir, '.bobbin/gate')), []);
});

test('@epic-execution @go-asks-instead-of-stopping other changes with a similar name stay untouched', (t) => {
  const dir = tempEpic('x');
  t.after(() => rm(dir));
  git(['branch', 'bobbin/demo-v2', 'HEAD'], dir);
  git(['worktree', 'add', '-b', 'bobbin-story/demo-v2.one', path.join(dir, '.bobbin/worktrees/demo-v2.one'), 'HEAD'], dir);
  gateFile(dir, 'v2.json', {story: 'demo-v2.one'});
  const r = cleanup(dir, 'demo', {force: true});
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(git(['branch', '--list', 'bobbin/demo-v2'], dir).trim() !== '', true);
  assert.equal(git(['branch', '--list', 'bobbin-story/demo-v2.one'], dir).trim() !== '', true);
  assert.equal(fs.existsSync(path.join(dir, '.bobbin/worktrees/demo-v2.one')), true);
  assert.deepEqual(fs.readdirSync(path.join(dir, '.bobbin/gate')), ['v2.json']);
});

test('@epic-execution @go-asks-instead-of-stopping --dry-run changes nothing and lists the removals', (t) => {
  const dir = tempEpic('x');
  t.after(() => rm(dir));
  gateFile(dir, 'a.json', {story: 'demo.one'});
  const before = snapshot(dir);
  const r = cleanup(dir, 'demo', {dryRun: true});
  assert.equal(r.ok, true);
  assert.deepEqual(r.removed.branches, ['bobbin/demo']);
  assert.deepEqual(r.removed.gateFiles, ['a.json']);
  assert.equal(r.removed.worktrees.length, 1);
  assert.equal(snapshot(dir), before);
});

function parkedFile(dir, change) {
  const d = path.join(dir, '.bobbin', 'lessons');
  fs.mkdirSync(d, {recursive: true});
  const p = path.join(d, `${change}.md`);
  fs.writeFileSync(p, '- [Tests] use PORT=0 (x, 2026-12-22)\n');
  return p;
}

test('@lessons-learned cleanup removes the parked lessons file and lists it', (t) => {
  const dir = tempEpic('x');
  t.after(() => rm(dir));
  const mine = parkedFile(dir, 'demo');
  const other = parkedFile(dir, 'other');
  const r = cleanup(dir, 'demo', {});
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.removed.lessons, [mine]);
  assert.equal(fs.existsSync(mine), false);
  assert.equal(fs.existsSync(other), true);
});

test('@lessons-learned --dry-run lists the parked lessons file and keeps it', (t) => {
  const dir = tempEpic('x');
  t.after(() => rm(dir));
  const mine = parkedFile(dir, 'demo');
  const r = cleanup(dir, 'demo', {dryRun: true});
  assert.deepEqual(r.removed.lessons, [mine]);
  assert.equal(fs.existsSync(mine), true);
});

test('@lessons-learned a parked file alone leaves needsForce empty', (t) => {
  const dir = tempEpic('x');
  t.after(() => rm(dir));
  parkedFile(dir, 'demo');
  const r = cleanup(dir, 'demo', {});
  assert.deepEqual(r.needsForce, []);
});

test('@lessons-learned the parked file of another change stays', (t) => {
  const dir = tempEpic('x');
  t.after(() => rm(dir));
  const other = parkedFile(dir, 'demo-v2');
  const r = cleanup(dir, 'demo', {});
  assert.deepEqual(r.removed.lessons, []);
  assert.equal(fs.existsSync(other), true);
});
