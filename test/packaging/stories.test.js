'use strict';
// The stories script end to end: spawned against a temp git repository with a committed change.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { git } = require('../../plugin/lib/git.js');

const SCRIPT = path.join(__dirname, '..', '..', 'plugin', 'scripts', 'stories.js');
const TASKS = [
  '# Tasks',
  '',
  '## 1. Core',
  'Story: core',
  'Paths: core/**',
  '',
  '- [ ] 1.1 Add the core thing',
  '  Verify with `node --test`.',
  '- [x] 1.2 Done thing',
  '',
  '## 2. Api',
  'Story: api',
  'Paths: api/**',
  'Depends: core',
  '',
  '- [ ] 2.1 Add the api thing',
  '',
].join('\n');

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

// Every tracked file has an owner: checkConfig rejects unowned tracked files.
function setup(tasks = TASKS) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-stories-')));
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  git(['config', 'commit.gpgsign', 'false'], repo);
  const config = {
    components: {
      core: { paths: ['core/**'], tests: 'none' },
      api: { paths: ['api/**'], tests: 'none', depends_on: ['core'] },
      openspec: { paths: ['openspec/**'], tests: 'none' },
      repo: { paths: ['*'], tests: 'none' },
    },
  };
  write(path.join(repo, 'bobbin.yaml'), JSON.stringify(config, null, 2)); // JSON is YAML
  write(path.join(repo, 'core', 'a.js'), 'a\n');
  write(path.join(repo, 'api', 'a.js'), 'a\n');
  write(path.join(repo, 'openspec', 'changes', 'demo', 'tasks.md'), tasks);
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  return repo;
}

const tasksFile = (repo) => path.join(repo, 'openspec', 'changes', 'demo', 'tasks.md');
const copyFile = (repo) => path.join(repo, '.bobbin', 'planning', 'demo', 'tasks.md');
const status = (repo) => git(['status', '--porcelain=v1', '--untracked-files=all'], repo);

function run(repo, args) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: repo, encoding: 'utf8' });
  const lines = r.stdout.split('\n').filter(Boolean);
  assert.equal(lines.length, 1, `expected one JSON line, got: ${r.stdout}${r.stderr}`);
  return { status: r.status, out: JSON.parse(lines[0]) };
}

function withRepo(t, tasks) {
  const repo = setup(tasks);
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  return repo;
}

test('@change-planning.check valid stories exit 0 with kept null and nothing uncommitted', (t) => {
  const repo = withRepo(t);
  const { status: code, out } = run(repo, ['check', 'demo']);
  assert.equal(code, 0, JSON.stringify(out));
  assert.equal(out.ok, true);
  assert.equal(out.change, 'demo');
  assert.equal(out.config, 'ok');
  assert.deepEqual(out.errors, []);
  assert.deepEqual(out.uncommitted, []);
  assert.equal(out.kept, null);
  assert.deepEqual(out.stories, [
    { id: 'demo.core', key: 'core', heading: '1. Core', paths: ['core/**'], depends: [], tasks: 2, done: 1 },
    { id: 'demo.api', key: 'api', heading: '2. Api', paths: ['api/**'], depends: ['core'], tasks: 1, done: 0 },
  ]);
});

test('@change-planning.check a group without Paths exits 1, names the group and changes no file', (t) => {
  const repo = withRepo(t, TASKS.replace('Paths: api/**\n', ''));
  const before = status(repo);
  const { status: code, out } = run(repo, ['check', 'demo']);
  assert.equal(code, 1);
  assert.equal(out.ok, false);
  assert.equal(out.config, 'ok');
  assert.deepEqual(out.errors.map((e) => e.code), ['missing-paths']);
  assert.match(out.errors[0].message, /"## 2\. Api"/);
  assert.equal(status(repo), before);
  assert.equal(fs.existsSync(path.join(repo, '.bobbin')), false);
});

test('@change-planning.check an edited tasks.md is reported as uncommitted', (t) => {
  const repo = withRepo(t);
  fs.appendFileSync(tasksFile(repo), '\nA note.\n');
  write(path.join(repo, 'openspec', 'changes', 'demo', 'notes.md'), 'n\n');
  write(path.join(repo, 'core', 'b.js'), 'b\n');
  const { status: code, out } = run(repo, ['check', 'demo']);
  assert.equal(code, 0, JSON.stringify(out));
  assert.deepEqual(out.uncommitted.sort(), ['openspec/changes/demo/notes.md', 'openspec/changes/demo/tasks.md']);
});

test('@change-planning.check an invalid bobbin.yaml exits 1 with config invalid', (t) => {
  const repo = withRepo(t);
  write(path.join(repo, 'bobbin.yaml'), JSON.stringify({ components: {} }));
  const { status: code, out } = run(repo, ['check', 'demo']);
  assert.equal(code, 1);
  assert.equal(out.ok, false);
  assert.equal(out.config, 'invalid');
  assert.ok(out.errors.length > 0);
  assert.deepEqual(out.stories, []);
});

test('@change-planning.check an unknown change and a missing tasks.md exit 2', (t) => {
  const repo = withRepo(t);
  let r = run(repo, ['check', 'nope']);
  assert.equal(r.status, 2);
  assert.equal(r.out.ok, false);
  assert.match(r.out.error, /nope/);
  fs.rmSync(tasksFile(repo));
  r = run(repo, ['check', 'demo']);
  assert.equal(r.status, 2);
  assert.match(r.out.error, /no tasks\.md/);
  r = run(repo, ['snapshot', 'demo']);
  assert.equal(r.status, 2);
  assert.equal(r.out.ok, false);
});

test('@change-planning.check outside a git repository exits 2', (t) => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-stories-nogit-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = run(dir, ['check', 'demo']);
  assert.equal(r.status, 2);
  assert.equal(r.out.ok, false);
});

test('@change-planning.check a snapshot then a reworded task fails with the old line in kept.missing', (t) => {
  const repo = withRepo(t);
  let r = run(repo, ['snapshot', 'demo']);
  assert.equal(r.status, 0);
  assert.deepEqual(r.out, { ok: true, change: 'demo', existing: false, path: '.bobbin/planning/demo/tasks.md' });
  assert.equal(fs.readFileSync(copyFile(repo), 'utf8'), TASKS);
  assert.equal(status(repo), '', 'the copy is ignored by git');

  r = run(repo, ['check', 'demo']);
  assert.equal(r.status, 0);
  assert.deepEqual(r.out.kept, { ok: true, missing: [], added: [] });

  fs.writeFileSync(tasksFile(repo), TASKS.replace('Add the core thing', 'Add a core thing'));
  r = run(repo, ['check', 'demo']);
  assert.equal(r.status, 1);
  assert.equal(r.out.ok, false);
  assert.deepEqual(r.out.errors, []);
  assert.equal(r.out.kept.ok, false);
  assert.deepEqual(r.out.kept.missing, [{ line: 7, text: '- [ ] 1.1 Add the core thing' }]);
});

test('@change-planning.check a second snapshot keeps the original copy and reports existing', (t) => {
  const repo = withRepo(t);
  run(repo, ['snapshot', 'demo']);
  fs.writeFileSync(tasksFile(repo), `${TASKS}\nEdited.\n`);
  const r = run(repo, ['snapshot', 'demo']);
  assert.equal(r.status, 0);
  assert.equal(r.out.ok, true);
  assert.equal(r.out.existing, true);
  assert.equal(fs.readFileSync(copyFile(repo), 'utf8'), TASKS);
});

test('@change-planning.check snapshot --remove deletes the copy and succeeds when there is none', (t) => {
  const repo = withRepo(t);
  run(repo, ['snapshot', 'demo']);
  let r = run(repo, ['snapshot', 'demo', '--remove']);
  assert.equal(r.status, 0);
  assert.equal(r.out.ok, true);
  assert.equal(fs.existsSync(copyFile(repo)), false);
  assert.equal(fs.existsSync(path.dirname(copyFile(repo))), false);
  r = run(repo, ['check', 'demo']);
  assert.equal(r.out.kept, null);
  r = run(repo, ['snapshot', 'demo', '--remove']);
  assert.equal(r.status, 0);
  assert.equal(r.out.ok, true);
});

test('@change-planning.check an unknown subcommand and bad arguments exit 2 with an error', (t) => {
  const repo = withRepo(t);
  for (const args of [['bogus'], [], ['check'], ['check', 'demo', 'extra'], ['check', 'demo', '--remove'], ['snapshot'], ['check', 'demo', '--what'], ['check', '../x']]) {
    const { status: code, out } = run(repo, args);
    assert.equal(code, 2, args.join(' '));
    assert.equal(out.ok, false);
    assert.equal(typeof out.error, 'string');
  }
});
