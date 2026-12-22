'use strict';
// The epic script end to end: spawned against a temp repository with a two-story change.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');
const {git} = require('../../plugin/lib/git.js');

const SCRIPT = path.join(__dirname, '..', '..', 'plugin', 'scripts', 'epic.js');

const YAML = JSON.stringify({ // JSON is YAML
  components: {
    lib: {
      paths: ['src/**', 'test/**'], tests: ['test/**'],
      story: [{name: 'unit', cmd: [process.execPath, '-e', 'process.exit(0)']}],
      component: [{name: 'comp', cmd: [process.execPath, '-e', 'process.exit(0)']}],
    },
    meta: {paths: ['bobbin.yaml', 'openspec/**'], tests: 'none'},
  },
  parallel: {max_workers: 2},
}, null, 2);

const TASKS = [
  '## 1. One', 'Story: one', 'Paths: src/one/**, test/one/**', 'Acceptance: ok', '', '- [ ] 1.1 first', '',
  '## 2. Two', 'Story: two', 'Paths: src/two/**, test/two/**', 'Depends: one', 'Acceptance: ok', '', '- [ ] 2.1 second', '',
].join('\n');

function setup(tasks = TASKS) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-epic-')));
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  git(['config', 'commit.gpgsign', 'false'], repo);
  fs.mkdirSync(path.join(repo, 'openspec', 'changes', 'demo'), {recursive: true});
  fs.mkdirSync(path.join(repo, 'src'), {recursive: true});
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), YAML);
  fs.writeFileSync(path.join(repo, 'src', 'x.txt'), 'x\n');
  fs.writeFileSync(path.join(repo, 'openspec', 'changes', 'demo', 'tasks.md'), tasks);
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  return repo;
}

const cleanup = (dir) => fs.rmSync(dir, {recursive: true, force: true});

function run(repo, args) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], {cwd: repo, encoding: 'utf8'});
  const lines = r.stdout.split('\n').filter(Boolean);
  assert.equal(lines.length, 1, `expected one JSON line, got: ${r.stdout}${r.stderr}`);
  return {status: r.status, out: JSON.parse(lines[0])};
}

function snapshot(repo) {
  return [git(['branch', '--list'], repo), git(['worktree', 'list'], repo), git(['status', '--porcelain'], repo)].join('\n---\n');
}

function work(wt, id) {
  fs.mkdirSync(path.join(wt, 'src', id), {recursive: true});
  fs.mkdirSync(path.join(wt, 'test', id), {recursive: true});
  fs.writeFileSync(path.join(wt, 'src', id, 'a.js'), 'exports.a = 1;\n');
  fs.writeFileSync(path.join(wt, 'test', id, 'a.test.js'), "require('node:test')('@demo a', () => {});\n");
}

test('@epic-test-tags @epic-execution a whole cycle ends with one Story commit per story on the epic branch', (t) => {
  const repo = setup();
  t.after(() => cleanup(repo));

  let r = run(repo, ['start', 'demo']);
  assert.equal(r.status, 0, JSON.stringify(r.out));
  assert.equal(r.out.ok, true);
  assert.equal(r.out.branch, 'bobbin/demo');
  assert.deepEqual(r.out.stories.map((s) => [s.id, s.state]), [['demo.one', 'todo'], ['demo.two', 'todo']]);

  r = run(repo, ['ready', 'demo']);
  assert.equal(r.status, 0);
  assert.deepEqual(r.out.dispatch, ['demo.one']);
  assert.deepEqual(r.out.waiting, [{id: 'demo.two', reason: 'depends'}]);

  for (const key of ['one', 'two']) {
    const id = `demo.${key}`;
    r = run(repo, ['prepare', id, '--change', 'demo']);
    assert.equal(r.status, 0, JSON.stringify(r.out));
    assert.equal(r.out.ok, true);
    work(r.out.worktree, key);

    r = run(repo, ['integrate', id, '--change', 'demo']);
    assert.equal(r.status, 0, JSON.stringify(r.out));
    r = run(repo, ['merge', id, '--change', 'demo']);
    assert.equal(r.status, 0, JSON.stringify(r.out));
    assert.equal(r.out.ok, true);
    assert.equal(fs.existsSync(path.join(repo, '.bobbin', 'worktrees', id)), false);
  }

  const log = git(['log', '--format=%B', 'bobbin/demo', '^main'], repo);
  assert.equal((log.match(/^Story: /gm) || []).length, 2);
  assert.match(log, /Story: demo\.one/);
  assert.match(log, /Story: demo\.two/);
  r = run(repo, ['ready', 'demo']);
  assert.equal(r.out.done, true);
  assert.equal(git(['rev-parse', '--abbrev-ref', 'HEAD'], repo).trim(), 'main');
});

test('@lessons-learned lessons parks a line, lists it and clears it', (t) => {
  const repo = setup();
  t.after(() => cleanup(repo));
  let r = run(repo, ['lessons', 'demo', '--park', 'run `node --test`', '--topic', 'Tests']);
  assert.equal(r.status, 0);
  assert.equal(r.out.parked.length, 1);
  assert.match(r.out.parked[0], /^- \[Tests\] run `node --test` \(demo, \d{4}-\d{2}-\d{2}\)$/);
  assert.equal(r.out.owned, true);
  r = run(repo, ['lessons', 'demo']);
  assert.equal(r.status, 0);
  assert.equal(r.out.parked.length, 1);
  r = run(repo, ['lessons', 'demo', '--clear']);
  assert.equal(r.status, 0);
  assert.deepEqual(r.out.parked, []);
});

test('@lessons-learned lessons with bad arguments exits 2 with an error', (t) => {
  const repo = setup();
  t.after(() => cleanup(repo));
  for (const args of [
    ['lessons', 'demo', '--park', 'x', '--topic', 'T', '--clear'],
    ['lessons', 'demo', '--park', 'x'],
    ['lessons', 'demo', '--park', '', '--topic', 'T'],
  ]) {
    const r = run(repo, args);
    assert.equal(r.status, 2, args.join(' '));
    assert.equal(typeof r.out.error, 'string');
  }
  assert.deepEqual(run(repo, ['lessons', 'demo']).out.parked, []);
});

test('@epic-execution ready takes --running, --held and --limit', (t) => {
  const repo = setup(TASKS.replace('Depends: one\n', ''));
  t.after(() => cleanup(repo));
  assert.equal(run(repo, ['start', 'demo']).status, 0);
  let r = run(repo, ['ready', 'demo', '--limit', '1']);
  assert.deepEqual(r.out.dispatch, ['demo.one']);
  assert.deepEqual(r.out.waiting, [{id: 'demo.two', reason: 'limit'}]);
  r = run(repo, ['ready', 'demo', '--held', 'demo.one']);
  assert.deepEqual(r.out.dispatch, ['demo.two']);
  r = run(repo, ['ready', 'demo', '--running', 'demo.one,demo.two']);
  assert.deepEqual(r.out.dispatch, []);
});

test('@epic-execution prepare of an existing worktree exits 1, discard then prepare works', (t) => {
  const repo = setup();
  t.after(() => cleanup(repo));
  run(repo, ['start', 'demo']);
  assert.equal(run(repo, ['prepare', 'demo.one', '--change', 'demo']).status, 0);
  const r = run(repo, ['prepare', 'demo.one', '--change', 'demo']);
  assert.equal(r.status, 1);
  assert.equal(r.out.stage, 'worktree-exists');
  assert.equal(run(repo, ['discard', 'demo.one', '--change', 'demo']).status, 0);
  assert.equal(run(repo, ['prepare', 'demo.one', '--change', 'demo']).status, 0);
});

test('@epic-execution integrate stopped at a stage exits 1', (t) => {
  const repo = setup();
  t.after(() => cleanup(repo));
  run(repo, ['start', 'demo']);
  run(repo, ['prepare', 'demo.one', '--change', 'demo']);
  const r = run(repo, ['integrate', 'demo.one', '--change', 'demo']);
  assert.equal(r.status, 1);
  assert.equal(r.out.ok, false);
  assert.equal(r.out.stage, 'empty');
});

test('@epic-execution commit-plan with no edits exits 0 and commits nothing', (t) => {
  const repo = setup();
  t.after(() => cleanup(repo));
  run(repo, ['start', 'demo']);
  const r = run(repo, ['commit-plan', 'demo']);
  assert.equal(r.status, 0);
  assert.equal(r.out.committed, false);
});

test('@epic-execution invalid stories exit 1 and create nothing', (t) => {
  const repo = setup(TASKS.replace('Paths: src/one/**, test/one/**', 'Paths: nowhere/**'));
  t.after(() => cleanup(repo));
  const before = snapshot(repo);
  const r = run(repo, ['start', 'demo']);
  assert.equal(r.status, 1);
  assert.equal(r.out.ok, false);
  assert.equal(r.out.stage, 'stories');
  assert.ok(r.out.errors.length > 0);
  assert.equal(snapshot(repo), before);
});

test('@epic-execution an unknown subcommand and an unknown story exit 2 and change nothing', (t) => {
  const repo = setup();
  t.after(() => cleanup(repo));
  assert.equal(run(repo, ['start', 'demo']).status, 0);
  const before = snapshot(repo);
  for (const args of [
    ['bogus'], [], ['start'], ['start', 'demo', '--what'], ['start', 'demo', '--hint', 'many'],
    ['ready', 'demo', '--limit', '0'], ['prepare', 'demo.one'], ['prepare', 'demo.one', '--change'],
    ['start', '../x'],
    ['prepare', 'demo.nope', '--change', 'demo'],
    ['integrate', 'demo.nope', '--change', 'demo'],
    ['merge', 'demo.nope', '--change', 'demo'],
    ['prepare', 'other.one', '--change', 'demo'],
  ]) {
    const {status, out} = run(repo, args);
    assert.equal(status, 2, args.join(' '));
    assert.equal(out.ok, false);
    assert.equal(typeof out.error, 'string');
  }
  assert.equal(snapshot(repo), before);
});

test('@epic-execution @go-asks-instead-of-stopping cleanup exits 0 after a merge, 1 for an unmerged epic, 2 for a bad flag', (t) => {
  const repo = setup();
  t.after(() => cleanup(repo));
  run(repo, ['start', 'demo']);
  for (const key of ['one', 'two']) {
    const id = `demo.${key}`;
    work(run(repo, ['prepare', id, '--change', 'demo']).out.worktree, key);
    assert.equal(run(repo, ['integrate', id, '--change', 'demo']).status, 0);
    assert.equal(run(repo, ['merge', id, '--change', 'demo']).status, 0);
  }

  let before = snapshot(repo);
  let r = run(repo, ['cleanup', 'demo', '--dry-run']);
  assert.equal(r.status, 1, JSON.stringify(r.out));
  assert.equal(r.out.epic, 'unmerged');
  assert.equal(snapshot(repo), before);

  r = run(repo, ['cleanup', 'demo', '--foo']);
  assert.equal(r.status, 2);
  assert.equal(snapshot(repo), before);

  git(['merge', '-q', '--ff-only', 'bobbin/demo'], repo);
  before = snapshot(repo);
  r = run(repo, ['cleanup', 'demo', '--dry-run']);
  assert.equal(r.status, 0, JSON.stringify(r.out));
  assert.equal(snapshot(repo), before);

  r = run(repo, ['cleanup', 'demo']);
  assert.equal(r.status, 0, JSON.stringify(r.out));
  assert.equal(r.out.epic, 'merged');
  assert.equal(git(['worktree', 'list', '--porcelain'], repo).split('\n').filter((l) => l.startsWith('worktree ')).length, 1);
  assert.equal(git(['branch', '--list', 'bobbin/*'], repo).trim(), '');
});

test('@epic-execution outside a repository exits 2 with an error', (t) => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-epic-none-')));
  t.after(() => cleanup(dir));
  const {status, out} = run(dir, ['start', 'demo']);
  assert.equal(status, 2);
  assert.equal(out.ok, false);
});

test('@commit-messages --message on merge exits 2', (t) => {
  const repo = setup();
  t.after(() => cleanup(repo));
  run(repo, ['start', 'demo']);
  run(repo, ['prepare', 'demo.one', '--change', 'demo']);
  const before = snapshot(repo);
  const r = run(repo, ['merge', 'demo.one', '--change', 'demo', '--message', 'x']);
  assert.equal(r.status, 2);
  assert.equal(r.out.ok, false);
  assert.equal(snapshot(repo), before);
});

test('@commit-messages a blank --message on integrate exits 2 and the epic tip is unchanged', (t) => {
  const repo = setup();
  t.after(() => cleanup(repo));
  run(repo, ['start', 'demo']);
  const wt = run(repo, ['prepare', 'demo.one', '--change', 'demo']).out.worktree;
  work(wt, 'one');
  const tip = git(['rev-parse', 'bobbin/demo'], repo);
  const r = run(repo, ['integrate', 'demo.one', '--change', 'demo', '--message', '  ']);
  assert.equal(r.status, 2);
  assert.equal(git(['rev-parse', 'bobbin/demo'], repo), tip);
  assert.equal(git(['rev-list', '--count', 'bobbin/demo..HEAD'], wt).trim(), '0');
});

test('@commit-messages integrate --message commits the text with one Story trailer', (t) => {
  const repo = setup();
  t.after(() => cleanup(repo));
  run(repo, ['start', 'demo']);
  const wt = run(repo, ['prepare', 'demo.one', '--change', 'demo']).out.worktree;
  work(wt, 'one');
  const r = run(repo, ['integrate', 'demo.one', '--change', 'demo', '--message', 'feat(demo): my words']);
  assert.equal(r.status, 0, JSON.stringify(r.out));
  assert.equal(git(['log', '-1', '--format=%s'], wt).trim(), 'feat(demo): my words');
  assert.equal(git(['log', '-1', '--format=%(trailers:only)'], wt).trim(), 'Story: demo.one');
});
