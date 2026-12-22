'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {git} = require('../../plugin/lib/git.js');
const E = require('../../plugin/lib/epic-start.js');

// --- helpers ------------------------------------------------------------------------------

function cfg(models = {}) {
  return {
    models: {worker: 'sonnet', escalator: 'opus', fixer: 'opus'},
    components: {
      a: {paths: ['src/a/**'], models: {worker: 'haiku', escalator: 'sonnet', fixer: 'opus'}},
      b: {paths: ['src/b/**'], models: {worker: 'sonnet', escalator: 'opus', fixer: 'opus'}},
      c: {paths: ['src/c/**'], models: {worker: 'sonnet', escalator: 'opus', fixer: 'opus'}},
    },
    ...models,
  };
}

function tasks(groups) {
  return groups.map((g) => {
    return `## ${g.key}\nStory: ${g.key}\nPaths: ${g.paths}\n${g.depends ? `Depends: ${g.depends}\n` : ''}Acceptance: ok\n\n- [${g.done ? 'x' : ' '}] 1.1 do ${g.key}\n`;
  }).join('\n');
}

const YAML = (max = 3) => `components:
  app:
    paths: ["src/**"]
    tests: none
  meta:
    paths: ["bobbin.yaml", "openspec/**"]
    tests: none
parallel:
  max_workers: ${max}
`;

function tempRepo({groups, max = 3, commitTasks = true} = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'epic-start-')));
  const g = (a) => git(a, dir);
  g(['init', '-q']);
  g(['config', 'user.name', 'T']);
  g(['config', 'user.email', 't@example.com']);
  g(['config', 'commit.gpgsign', 'false']);
  fs.mkdirSync(path.join(dir, 'openspec/changes/demo'), {recursive: true});
  fs.mkdirSync(path.join(dir, 'src'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'bobbin.yaml'), YAML(max));
  fs.writeFileSync(path.join(dir, 'src/x.txt'), 'x\n');
  fs.writeFileSync(path.join(dir, 'openspec/changes/demo/tasks.md'),
    tasks(groups || [{key: 'one', paths: 'src/one/**'}, {key: 'two', paths: 'src/two/**', depends: 'one'}]));
  if (commitTasks) {
    g(['add', '-A']);
    g(['commit', '-q', '-m', 'init']);
  }
  return dir;
}

const cleanup = (dir) => {
  try {
    fs.rmSync(dir, {recursive: true, force: true});
  } catch { /* best effort */
  }
};

function snapshot(dir) {
  return {
    branches: git(['branch', '--list'], dir),
    head: git(['rev-parse', 'HEAD'], dir),
    status: git(['status', '--porcelain'], dir),
    tasks: fs.readFileSync(path.join(dir, 'openspec/changes/demo/tasks.md'), 'utf8'),
  };
}

// Repo whose bobbin.yaml has the given notes block (YAML text), docs/c.md committed.
function notesRepo(notesYaml) {
  const dir = tempRepo();
  fs.writeFileSync(path.join(dir, 'src/c.md'), 'conductor notes\n');
  fs.writeFileSync(path.join(dir, 'bobbin.yaml'), `${notesYaml}${YAML()}`);
  git(['add', '-A'], dir);
  git(['commit', '-q', '-m', 'notes'], dir);
  return dir;
}

test('@agent-notes three roles give overall and conductor notes, not the worker note', () => {
  const dir = notesRepo('notes:\n  overall: all\n  worker: w\n  conductor: c\n');
  try {
    const r = E.start(dir, 'demo', {});
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.conductorNotes, ['all', 'c']);
  } finally {
    cleanup(dir);
  }
});

test('@agent-notes a pointer gives the absolute path in the main checkout', () => {
  const dir = notesRepo('notes:\n  conductor:\n    file: src/c.md\n');
  try {
    const r = E.start(dir, 'demo', {});
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.conductorNotes, [`Read \`${path.join(dir, 'src/c.md')}\` for these notes.`]);
  } finally {
    cleanup(dir);
  }
});

test('@agent-notes without notes the list is empty', () => {
  const dir = tempRepo();
  try {
    const r = E.start(dir, 'demo', {});
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.conductorNotes, []);
  } finally {
    cleanup(dir);
  }
});

test('@agent-notes a resumed run returns the notes too', () => {
  const dir = notesRepo('notes:\n  overall: all\n  conductor: c\n');
  try {
    assert.equal(E.start(dir, 'demo', {}).ok, true);
    const r = E.start(dir, 'demo', {});
    assert.equal(r.resumed, true);
    assert.deepEqual(r.conductorNotes, ['all', 'c']);
  } finally {
    cleanup(dir);
  }
});

test('@lessons-learned start returns the parked lines, also for a resumed run', () => {
  const dir = tempRepo();
  try {
    assert.deepEqual(E.start(dir, 'demo', {}).parkedLessons, []);
    const line = require('../../plugin/lib/lessons.js').park(dir, 'demo', 'Tests', 'x', {date: '2026-12-22'});
    const first = E.start(dir, 'demo', {});
    assert.deepEqual(first.parkedLessons, [line]);
    const again = E.start(dir, 'demo', {});
    assert.equal(again.resumed, true);
    assert.deepEqual(again.parkedLessons, [line]);
  } finally {
    cleanup(dir);
  }
});

test('@lessons-learned start without a parked file returns an empty list', () => {
  const dir = tempRepo();
  try {
    const r = E.start(dir, 'demo', {});
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.parkedLessons, []);
  } finally {
    cleanup(dir);
  }
});

// --- helpers of 3.1 ---------------------------------------------------------------------

test('@epic-execution story in one component uses that component models', () => {
  assert.deepEqual(E.storyModels(cfg(), ['src/a/**']), {worker: 'haiku', escalator: 'sonnet'});
});

test('@epic-execution story across components takes the strongest models', () => {
  assert.deepEqual(E.storyModels(cfg(), ['src/a/x.js', 'src/b/**']), {worker: 'sonnet', escalator: 'opus'});
});

test('@epic-execution @component-fixer fix story models are the fixer for every attempt', () => {
  assert.deepEqual(E.fixModels(cfg(), ['src/a/**']), {component: null, worker: 'opus', escalator: 'opus'});
});

test('@component-fixer fixModels takes the strongest own fixer and ignores components without one', () => {
  const c = cfg();
  c.components.a.ownFixer = 'haiku';
  c.components.b.ownFixer = 'sonnet';
  assert.equal(E.fixModels(c, ['src/a/x.js']).component, 'haiku');
  assert.equal(E.fixModels(c, ['src/a/x.js', 'src/b/**']).component, 'sonnet');
  assert.equal(E.fixModels(c, ['src/a/x.js', 'src/c/**']).component, 'haiku');
  assert.equal(E.fixModels(c, ['src/c/**']).component, null);
  assert.deepEqual(E.fixModels(c, ['src/b/**']), {component: 'sonnet', worker: 'opus', escalator: 'opus'});
});

test('@component-fixer fixModels without paths has no component fixer', () => {
  const c = cfg();
  c.components.a.ownFixer = 'haiku';
  assert.equal(E.fixModels(c).component, null);
  assert.equal(E.fixModels(c, null).component, null);
  assert.equal(E.fixModels(c, []).component, null);
});

function withWarnings(warnings) {
  const real = require('../../plugin/lib/validate-config.js').checkConfig;
  return {checkConfig: (main) => ({...real(main), warnings})};
}

test('@component-fixer start returns the same-fixer warning', () => {
  const dir = tempRepo();
  try {
    const same = {code: 'same-fixer', message: 'same', where: 'components.app.models.fixer'};
    const r = E.start(dir, 'demo', {}, withWarnings([{code: 'unowned-file', message: 'x', where: 'components'}, same]));
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.warnings.slice(0, 1), [same]);
  } finally {
    cleanup(dir);
  }
});

test('@component-fixer start does not return other config warnings', () => {
  const dir = tempRepo();
  try {
    const r = E.start(dir, 'demo', {}, withWarnings([{code: 'unowned-file', message: 'x', where: 'components'}]));
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.warnings.some((w) => w.code === 'unowned-file'), false);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution a fix ID resolves to a fix story', () => {
  const s = E.findStory([{id: 'demo.one', tasks: []}], 'demo.fix-2', 'demo');
  assert.equal(s.fix, true);
  assert.equal(s.id, 'demo.fix-2');
  assert.equal(s.paths, null);
});

test('@epic-execution a planned story is found and an unknown ID is an error', () => {
  const stories = [{id: 'demo.one', paths: ['src/**'], tasks: []}];
  assert.equal(E.findStory(stories, 'demo.one', 'demo').fix, false);
  assert.throws(() => E.findStory(stories, 'demo.nope', 'demo'), /Unknown story "demo.nope"/);
  assert.throws(() => E.findStory(stories, 'other.fix-1', 'demo'), /Unknown story/);
});

test('@epic-execution paths and branch names', () => {
  assert.equal(E.epicBranch('demo'), 'bobbin/demo');
  assert.equal(E.storyBranch('demo.one'), 'bobbin-story/demo.one');
  assert.equal(E.epicPath('/m', 'demo'), path.join('/m', '.bobbin', 'epics', 'demo'));
  assert.equal(E.storyWorktree('/m', 'demo.one'), path.join('/m', '.bobbin', 'worktrees', 'demo.one'));
});

// --- start ------------------------------------------------------------------------------

test('@epic-execution first run creates the branch and worktree and lists the stories', () => {
  const dir = tempRepo();
  try {
    const before = snapshot(dir);
    const r = E.start(dir, 'demo', {});
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.resumed, false);
    assert.equal(r.branch, 'bobbin/demo');
    assert.deepEqual(r.stories.map((s) => [s.id, s.state]), [['demo.one', 'todo'], ['demo.two', 'todo']]);
    assert.deepEqual(r.stories[0].models, {worker: 'sonnet', escalator: 'opus'});
    assert.equal(r.limit, 3);
    assert.equal(r.note, null);
    assert.ok(fs.existsSync(path.join(dir, '.bobbin', 'epics', 'demo', 'bobbin.yaml')));
    assert.ok(fs.existsSync(path.join(dir, '.bobbin', '.gitignore')));
    assert.match(git(['branch', '--list', 'bobbin/demo'], dir), /bobbin\/demo/);
    // main checkout: branch, HEAD, files unchanged
    const after = snapshot(dir);
    assert.equal(after.head, before.head);
    assert.equal(after.status, before.status);
    assert.equal(after.tasks, before.tasks);
    assert.match(git(['branch', '--show-current'], dir), /\w/);
    assert.equal(git(['branch', '--show-current'], dir), before.branches.split('\n').find((l) => l.startsWith('*')).slice(2) + '\n');
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution invalid stories create no branch and no worktree', () => {
  const dir = tempRepo({groups: [{key: 'one', paths: 'nowhere/**'}]});
  try {
    const r = E.start(dir, 'demo', {});
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'stories');
    assert.ok(r.errors.length > 0);
    assert.equal(git(['branch', '--list', 'bobbin/demo'], dir).trim(), '');
    assert.ok(!fs.existsSync(path.join(dir, '.bobbin', 'epics')));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution uncommitted change folder creates nothing and names the files', () => {
  const dir = tempRepo();
  try {
    fs.appendFileSync(path.join(dir, 'openspec/changes/demo/tasks.md'), '\n');
    const r = E.start(dir, 'demo', {});
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'uncommitted');
    assert.deepEqual(r.files, ['openspec/changes/demo/tasks.md']);
    assert.equal(git(['branch', '--list', 'bobbin/demo'], dir).trim(), '');
    assert.ok(!fs.existsSync(path.join(dir, '.bobbin', 'epics')));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution epic worktree missing is recreated from the existing branch', () => {
  const dir = tempRepo();
  try {
    assert.equal(E.start(dir, 'demo', {}).ok, true);
    fs.rmSync(path.join(dir, '.bobbin'), {recursive: true, force: true});
    const r = E.start(dir, 'demo', {});
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.resumed, true);
    assert.ok(fs.existsSync(path.join(dir, '.bobbin', 'epics', 'demo', 'bobbin.yaml')));
    assert.ok(fs.existsSync(path.join(dir, '.bobbin', '.gitignore')));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution a done story is ticked on the epic branch only', () => {
  const dir = tempRepo();
  try {
    assert.equal(E.start(dir, 'demo', {}).ok, true);
    const epic = path.join(dir, '.bobbin', 'epics', 'demo');
    const file = path.join(epic, 'openspec/changes/demo/tasks.md');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('- [ ] 1.1 do one', '- [x] 1.1 do one'));
    git(['commit', '-q', '-am', 'tick'], epic);
    const r = E.start(dir, 'demo', {});
    assert.equal(r.resumed, true);
    assert.deepEqual(r.stories.map((s) => s.state), ['done', 'todo']);
    assert.match(fs.readFileSync(path.join(dir, 'openspec/changes/demo/tasks.md'), 'utf8'), /\[ \] 1\.1 do one/);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution a hint above the ceiling is lowered with a note', () => {
  const dir = tempRepo({max: 3});
  try {
    const r = E.start(dir, 'demo', {hint: '8'});
    assert.equal(r.limit, 3);
    assert.match(r.note, /8.*3/);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution a hint below the ceiling is kept and sequential gives 1', () => {
  const dir = tempRepo({max: 3});
  try {
    assert.equal(E.start(dir, 'demo', {hint: 2}).limit, 2);
    const r = E.start(dir, 'demo', {hint: 'sequential'});
    assert.equal(r.limit, 1);
    assert.equal(r.note, null);
    assert.equal(E.start(dir, 'demo', {hint: 'many'}).ok, false);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution leftover story and fix worktrees are reported', () => {
  const dir = tempRepo();
  try {
    assert.equal(E.start(dir, 'demo', {}).ok, true);
    const wt = path.join(dir, '.bobbin', 'worktrees', 'demo.one');
    git(['worktree', 'add', '-b', 'bobbin-story/demo.one', wt, 'bobbin/demo'], dir);
    fs.writeFileSync(path.join(wt, 'src', 'new.txt'), 'n\n');
    git(['add', '-A'], wt);
    git(['commit', '-q', '-m', 'work'], wt);
    fs.writeFileSync(path.join(wt, 'src', 'dirty.txt'), 'd\n');
    const fixWt = path.join(dir, '.bobbin', 'worktrees', 'demo.fix-1');
    git(['worktree', 'add', '-b', 'bobbin-story/demo.fix-1', fixWt, 'bobbin/demo'], dir);

    const r = E.start(dir, 'demo', {});
    const one = r.stories.find((s) => s.id === 'demo.one');
    assert.equal(one.state, 'running');
    assert.equal(one.leftover.changed, 1);
    assert.equal(one.leftover.commitsAhead, 1);
    assert.equal(one.leftover.exhausted, false);
    assert.deepEqual(r.fixes.map((f) => [f.id, f.changed, f.commitsAhead]), [['demo.fix-1', 0, 0]]);
    assert.equal(r.stories.find((s) => s.id === 'demo.two').leftover, undefined);
  } finally {
    cleanup(dir);
  }
});

// --- ready ------------------------------------------------------------------------------

function fakeDeps(groups, {worktrees = []} = {}) {
  return {
    loadGateConfig: () => ({ok: true, config: {parallel: {max_workers: 3}}}),
    readFile: () => tasks(groups),
    exists: (p) => p.endsWith('tasks.md') || worktrees.some((id) => p === E.storyWorktree('/m', id)),
  };
}

const g = (key, paths, extra = {}) => ({key, paths, ...extra});

test('@epic-execution overlapping stories dispatch one and the other waits with overlap', () => {
  const r = E.ready('/m', 'demo', {running: [], held: [], limit: 3},
    fakeDeps([g('a', 'src/Upload/**'), g('b', 'src/Upload/Parser.cs'), g('c', 'src/Api/**')]));
  assert.deepEqual(r.dispatch, ['demo.a', 'demo.c']);
  assert.deepEqual(r.waiting, [{id: 'demo.b', reason: 'overlap'}]);
});

test('@epic-execution a dependent story waits with depends until its dependency is ticked', () => {
  const groups = [g('a', 'src/a/**'), g('b', 'src/b/**', {depends: 'a'})];
  let r = E.ready('/m', 'demo', {running: [], held: [], limit: 3}, fakeDeps(groups));
  assert.deepEqual(r.dispatch, ['demo.a']);
  assert.deepEqual(r.waiting, [{id: 'demo.b', reason: 'depends'}]);
  r = E.ready('/m', 'demo', {running: [], held: [], limit: 3}, fakeDeps([{...groups[0], done: true}, groups[1]]));
  assert.deepEqual(r.dispatch, ['demo.b']);
});

test('@epic-execution a dependent of a held story is blocked-by-held, transitively', () => {
  const groups = [g('a', 'src/a/**'), g('b', 'src/b/**', {depends: 'a'}), g('c', 'src/c/**', {depends: 'b'})];
  const r = E.ready('/m', 'demo', {running: [], held: ['demo.a'], limit: 3}, fakeDeps(groups));
  assert.deepEqual(r.dispatch, []);
  assert.deepEqual(r.waiting, [{id: 'demo.b', reason: 'blocked-by-held'}, {id: 'demo.c', reason: 'blocked-by-held'}]);
  assert.equal(r.stuck, true);
  assert.equal(r.done, false);
});

test('@epic-execution five independent stories, limit 3 and one running dispatch two', () => {
  const groups = ['a', 'b', 'c', 'd', 'e'].map((k) => g(k, `src/${k}/**`));
  const r = E.ready('/m', 'demo', {running: ['demo.a'], held: [], limit: 3}, fakeDeps(groups, {worktrees: ['demo.a']}));
  assert.deepEqual(r.dispatch, ['demo.b', 'demo.c']);
  assert.deepEqual(r.waiting, [{id: 'demo.d', reason: 'limit'}, {id: 'demo.e', reason: 'limit'}]);
  assert.equal(r.stuck, false);
});

test('@epic-execution all stories done gives done', () => {
  const r = E.ready('/m', 'demo', {running: [], held: [], limit: 3}, fakeDeps([g('a', 'src/a/**', {done: true})]));
  assert.equal(r.done, true);
  assert.deepEqual(r.dispatch, []);
});

test('@epic-execution a story with a worktree is not dispatched and still blocks overlap', () => {
  const groups = [g('a', 'src/a/**'), g('b', 'src/a/x.js'), g('c', 'src/c/**')];
  const r = E.ready('/m', 'demo', {running: [], held: [], limit: 3}, fakeDeps(groups, {worktrees: ['demo.a']}));
  assert.deepEqual(r.dispatch, ['demo.c']);
  assert.deepEqual(r.waiting, [{id: 'demo.b', reason: 'overlap'}]);
  assert.equal(r.stuck, false);
});

test('@epic-execution ready reads the epic worktree of a real repository', () => {
  const dir = tempRepo();
  try {
    assert.equal(E.start(dir, 'demo', {}).ok, true);
    const r = E.ready(dir, 'demo', {running: [], held: [], limit: 3});
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.dispatch, ['demo.one']);
    assert.deepEqual(r.waiting, [{id: 'demo.two', reason: 'depends'}]);
  } finally {
    cleanup(dir);
  }
});
