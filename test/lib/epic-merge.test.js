'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {git} = require('../../plugin/lib/git.js');
const S = require('../../plugin/lib/epic-start.js');
const P = require('../../plugin/lib/epic-prepare.js');
const M = require('../../plugin/lib/epic-merge.js');

// --- helpers ------------------------------------------------------------------------------

const YAML = `components:
  lib:
    paths: ["src/**", "test/**"]
    tests: ["test/**"]
    story:
      - name: unit
        cmd: ["node", "--test"]
    component:
      - name: comp
        cmd: ["node", "--test"]
  docs:
    paths: ["docs/**"]
    tests: none
  meta:
    paths: ["bobbin.yaml", "openspec/**"]
    tests: none
`;

const tasksText = (eol = '\n') => [
  '## 1. One', 'Story: one', 'Paths: src/one/**, test/one/**, docs/**', 'Acceptance: ok', '',
  '- [ ] 1.1 first of one', '- [ ] 1.2 second of one', '',
  '## 2. Two', 'Story: two', 'Paths: src/two/**, test/two/**', 'Acceptance: ok', '',
  '- [ ] 2.1 only of two', '',
].join(eol);

function tempEpic({eol = '\n'} = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'epic-merge-')));
  const g = (a) => git(a, dir);
  g(['init', '-q']);
  g(['config', 'user.name', 'T']);
  g(['config', 'user.email', 't@example.com']);
  g(['config', 'commit.gpgsign', 'false']);
  g(['config', 'core.autocrlf', 'false']);
  fs.mkdirSync(path.join(dir, 'openspec/changes/demo'), {recursive: true});
  fs.mkdirSync(path.join(dir, 'src/one'), {recursive: true});
  fs.mkdirSync(path.join(dir, 'docs'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'bobbin.yaml'), YAML);
  fs.writeFileSync(path.join(dir, 'src/one/shared.txt'), 'line\n');
  fs.writeFileSync(path.join(dir, 'openspec/changes/demo/tasks.md'), tasksText(eol));
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'init']);
  const r = S.start(dir, 'demo', {});
  assert.equal(r.ok, true, JSON.stringify(r));
  return dir;
}

const cleanup = (dir) => {
  try {
    fs.rmSync(dir, {recursive: true, force: true});
  } catch { /* best effort */
  }
};

// A prepared story worktree with files written by a pretend worker.
function worker(dir, id, files) {
  const r = P.prepare(dir, 'demo', id);
  assert.equal(r.ok, true, JSON.stringify(r));
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(r.worktree, f)), {recursive: true});
    fs.writeFileSync(path.join(r.worktree, f), text);
  }
  return r.worktree;
}

const GOOD = {'src/one/a.js': 'exports.a = 1;\n', 'test/one/a.test.js': "require('node:test')('@demo a', () => {});\n"};

const epicDir = (dir) => path.join(dir, '.bobbin', 'epics', 'demo');
const epicCommit = (dir, file, text) => {
  const epic = epicDir(dir);
  fs.mkdirSync(path.dirname(path.join(epic, file)), {recursive: true});
  fs.writeFileSync(path.join(epic, file), text);
  git(['add', '-A'], epic);
  git(['commit', '-q', '-m', `add ${file}`], epic);
};
const count = (dir, range) => Number(git(['rev-list', '--count', range], dir).trim());
const tip = (dir) => git(['rev-parse', 'bobbin/demo'], dir).trim();
const epicTasks = (dir) => fs.readFileSync(path.join(epicDir(dir), 'openspec/changes/demo/tasks.md'), 'utf8');

// --- integrate --------------------------------------------------------------------------

test('@epic-execution @commit-messages worker finished: committed with the trailer, rebased and clean', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', GOOD);
    epicCommit(dir, 'src/two/b.js', 'exports.b = 2;\n'); // the epic moved on
    const r = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.files.sort(), ['src/one/a.js', 'test/one/a.test.js']);
    assert.equal(git(['status', '--porcelain'], wt).trim(), '');
    assert.equal(count(wt, 'bobbin/demo..HEAD'), 1);
    assert.equal(git(['merge-base', '--is-ancestor', 'bobbin/demo', 'HEAD'], wt), '');
    const msg = git(['log', '-1', '--format=%B'], wt);
    assert.match(msg, /^feat\(demo\): One/);
    assert.match(msg, /^Story: demo\.one$/m);
    assert.equal(r.base, tip(dir));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution done after the budget stops at the budget stage and commits nothing', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', GOOD);
    const gd = path.join(dir, '.bobbin', 'gate');
    fs.mkdirSync(gd, {recursive: true});
    fs.writeFileSync(path.join(gd, 'a1.json'), JSON.stringify({failures: 3, exhausted: true, story: 'demo.one'}));
    const r = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'budget');
    assert.equal(count(wt, 'bobbin/demo..HEAD'), 0);
    assert.ok(git(['status', '--porcelain'], wt).includes('src/one/a.js'));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution nothing to commit stops at the empty stage', () => {
  const dir = tempEpic();
  try {
    worker(dir, 'demo.one', {});
    const r = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'empty');
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution rebase conflict aborts the rebase and leaves the worktree clean on its own commit', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', {...GOOD, 'src/one/shared.txt': 'story version\n'});
    epicCommit(dir, 'src/one/shared.txt', 'epic version\n');
    const r = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'conflict');
    assert.deepEqual(r.files, ['src/one/shared.txt']);
    assert.equal(git(['status', '--porcelain'], wt).trim(), '');
    assert.equal(git(['branch', '--show-current'], wt).trim(), 'bobbin-story/demo.one');
    assert.equal(count(wt, 'bobbin/demo..HEAD'), 1);
    assert.match(git(['log', '-1', '--format=%B'], wt), /^Story: demo\.one$/m);
    assert.equal(fs.readFileSync(path.join(wt, 'src/one/shared.txt'), 'utf8'), 'story version\n');
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution path violation lists the file outside the allowed paths', () => {
  const dir = tempEpic();
  try {
    worker(dir, 'demo.one', {...GOOD, 'src/two/stray.js': 'x\n'});
    const r = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'paths');
    assert.deepEqual(r.files, ['src/two/stray.js']);
  } finally {
    cleanup(dir);
  }
});

test('@epic-test-tags @epic-execution missing tagged test stops at the untagged stage', () => {
  const dir = tempEpic();
  try {
    worker(dir, 'demo.one', {
      'src/one/a.js': 'exports.a = 1;\n',
      'test/one/a.test.js': "require('node:test')('a', () => {});\n"
    });
    const r = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'untagged');
    assert.match(r.message, /no tagged tests for demo \(story demo\.one\)/);
    assert.match(r.message, /no line added to test\/\*\* carries "demo"/);
  } finally {
    cleanup(dir);
  }
});

test('@epic-test-tags @epic-execution a tag only in old lines of the epic stops at the untagged stage', () => {
  const dir = tempEpic();
  try {
    epicCommit(dir, 'test/one/old.test.js', "require('node:test')('@demo old', () => {});\n");
    worker(dir, 'demo.one', {
      'src/one/a.js': 'exports.a = 1;\n',
      'test/one/old.test.js': "require('node:test')('@demo old', () => {});\nrequire('node:test')('new', () => {});\n",
    });
    const r = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'untagged');
  } finally {
    cleanup(dir);
  }
});

test('@epic-test-tags @epic-execution a tag in a line the story adds to an existing test file passes', () => {
  const dir = tempEpic();
  try {
    epicCommit(dir, 'test/one/old.test.js', "require('node:test')('@demo old', () => {});\n");
    worker(dir, 'demo.one', {
      'src/one/a.js': 'exports.a = 1;\n',
      'test/one/old.test.js': "require('node:test')('@demo old', () => {});\nrequire('node:test')('@demo new', () => {});\n",
    });
    const r = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(r.ok, true, JSON.stringify(r));
  } finally {
    cleanup(dir);
  }
});

test('@epic-test-tags @epic-execution mark.<change_safe> passes; the story ID form and a longer name block', () => {
  const cases = [
    ['@pytest.mark.demo\n', true],
    ['@demo.one a\n', false],
    ['@demo-v2 a\n', false],
  ];
  for (const [line, ok] of cases) {
    const dir = tempEpic();
    try {
      worker(dir, 'demo.one', {'src/one/a.js': 'exports.a = 1;\n', 'test/one/a.test.js': line});
      const r = M.integrate(dir, 'demo', 'demo.one');
      assert.equal(r.ok, ok, `${line} ${JSON.stringify(r)}`);
      if (!ok) assert.equal(r.stage, 'untagged');
    } finally {
      cleanup(dir);
    }
  }
});

test('@epic-test-tags @epic-execution mixed components: a docs change does not excuse missing tags under tests', () => {
  const dir = tempEpic();
  try {
    worker(dir, 'demo.one', {'docs/readme.md': '@demo\n', 'src/one/a.js': 'exports.a = 1;\n'});
    const r = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'untagged');
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution story in a component without tests needs no tagged test', () => {
  const dir = tempEpic();
  try {
    worker(dir, 'demo.one', {'docs/readme.md': 'hello\n'});
    const r = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(r.ok, true, JSON.stringify(r));
  } finally {
    cleanup(dir);
  }
});

test('@prose-needs-no-test a prose-only story in a component with tests globs merges', () => {
  const dir = tempEpic();
  try {
    worker(dir, 'demo.one', {'src/one/README.md': 'hello\n'});
    const r = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(r.ok, true, JSON.stringify(r));
    const m = M.merge(dir, 'demo', 'demo.one');
    assert.equal(m.ok, true, JSON.stringify(m));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution fix story needs no tagged test', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.fix-1', {'src/two/fix.js': 'exports.f = 1;\n', 'docs/note.md': 'n\n'});
    const r = M.integrate(dir, 'demo', 'demo.fix-1');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.match(git(['log', '-1', '--format=%B'], wt), /^Story: demo\.fix-1$/m);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution fix edits the plan stops at the paths stage', () => {
  const dir = tempEpic();
  try {
    worker(dir, 'demo.fix-1', {
      'src/two/fix.js': 'exports.f = 1;\n',
      'openspec/changes/demo/tasks.md': tasksText().replace('only of two', 'changed'),
    });
    const r = M.integrate(dir, 'demo', 'demo.fix-1');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'paths');
    assert.deepEqual(r.files, ['openspec/changes/demo/tasks.md']);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution fix edits bobbin.yaml stops at the paths stage', () => {
  const dir = tempEpic();
  try {
    worker(dir, 'demo.fix-1', {'bobbin.yaml': YAML + '# changed\n'});
    const r = M.integrate(dir, 'demo', 'demo.fix-1');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'paths');
    assert.deepEqual(r.files, ['bobbin.yaml']);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution work already committed after a resume is not committed twice', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', GOOD);
    assert.equal(M.integrate(dir, 'demo', 'demo.one').ok, true);
    const head = git(['rev-parse', 'HEAD'], wt).trim();
    const again = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(again.ok, true, JSON.stringify(again));
    assert.equal(git(['rev-parse', 'HEAD'], wt).trim(), head);
    assert.equal(count(wt, 'bobbin/demo..HEAD'), 1);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution several worker commits become one commit with the trailer', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', GOOD);
    git(['add', '-A'], wt);
    git(['commit', '-q', '-m', 'wip'], wt);
    fs.writeFileSync(path.join(wt, 'src/one/c.js'), 'exports.c = 3;\n');
    git(['add', '-A'], wt);
    git(['commit', '-q', '-m', 'more'], wt);
    const r = M.integrate(dir, 'demo', 'demo.one');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(count(wt, 'bobbin/demo..HEAD'), 1);
    assert.match(git(['log', '-1', '--format=%B'], wt), /^Story: demo\.one$/m);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution unknown story is an error', () => {
  const dir = tempEpic();
  try {
    const r = M.integrate(dir, 'demo', 'demo.nope');
    assert.equal(r.ok, false);
    assert.match(r.error, /Unknown story/);
  } finally {
    cleanup(dir);
  }
});

// --- merge ------------------------------------------------------------------------------

test('@epic-execution clean integration: one commit, only this story ticked, worktree and branch removed', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', GOOD);
    const before = tip(dir);
    assert.equal(M.integrate(dir, 'demo', 'demo.one').ok, true);
    const r = M.merge(dir, 'demo', 'demo.one');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(count(dir, `${before}..bobbin/demo`), 1);
    assert.equal(r.tip, tip(dir));
    assert.equal(r.ticked.length, 2);
    const t = epicTasks(dir);
    assert.match(t, /- \[x\] 1\.1 first of one/);
    assert.match(t, /- \[x\] 1\.2 second of one/);
    assert.match(t, /- \[ \] 2\.1 only of two/);
    const changed = git(['diff', '--name-only', before, 'bobbin/demo'], dir).split(/\r?\n/).filter(Boolean).sort();
    assert.deepEqual(changed, ['openspec/changes/demo/tasks.md', 'src/one/a.js', 'test/one/a.test.js']);
    assert.match(git(['log', '-1', '--format=%B', 'bobbin/demo'], dir), /^Story: demo\.one$/m);
    assert.ok(!fs.existsSync(wt));
    assert.equal(git(['branch', '--list', 'bobbin-story/demo.one'], dir).trim(), '');
    assert.equal(git(['status', '--porcelain'], epicDir(dir)).trim(), '');
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution ticking keeps CRLF line endings', () => {
  const dir = tempEpic({eol: '\r\n'});
  try {
    worker(dir, 'demo.one', GOOD);
    assert.equal(M.integrate(dir, 'demo', 'demo.one').ok, true);
    assert.equal(M.merge(dir, 'demo', 'demo.one').ok, true);
    const expected = tasksText('\r\n').replace('[ ] 1.1', '[x] 1.1').replace('[ ] 1.2', '[x] 1.2');
    assert.equal(epicTasks(dir), expected);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution a fix story ticks nothing', () => {
  const dir = tempEpic();
  try {
    worker(dir, 'demo.fix-1', {'src/two/fix.js': 'exports.f = 1;\n'});
    assert.equal(M.integrate(dir, 'demo', 'demo.fix-1').ok, true);
    const r = M.merge(dir, 'demo', 'demo.fix-1');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.ticked, []);
    assert.equal(epicTasks(dir), tasksText());
    assert.match(git(['log', '-1', '--format=%B', 'bobbin/demo'], dir), /^Story: demo\.fix-1$/m);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution refuses a story that is not exactly one commit ahead and changes nothing', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', GOOD);
    // zero commits ahead
    let r = M.merge(dir, 'demo', 'demo.one');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'not-ready');
    assert.equal(r.commitsAhead, 0);
    // two commits ahead
    git(['add', '-A'], wt);
    git(['commit', '-q', '-m', 'one'], wt);
    fs.writeFileSync(path.join(wt, 'src/one/c.js'), 'x\n');
    git(['add', '-A'], wt);
    git(['commit', '-q', '-m', 'two'], wt);
    const head = git(['rev-parse', 'HEAD'], wt).trim();
    const epicTip = tip(dir);
    r = M.merge(dir, 'demo', 'demo.one');
    assert.equal(r.ok, false);
    assert.equal(r.commitsAhead, 2);
    assert.equal(git(['rev-parse', 'HEAD'], wt).trim(), head);
    assert.equal(tip(dir), epicTip);
    assert.equal(epicTasks(dir), tasksText());
    assert.ok(fs.existsSync(wt));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution refuses a story that is not rebased on the epic tip', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', GOOD);
    git(['add', '-A'], wt);
    git(['commit', '-q', '-m', 'one'], wt);
    epicCommit(dir, 'src/two/b.js', 'x\n');
    const r = M.merge(dir, 'demo', 'demo.one');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'not-ready');
    assert.equal(epicTasks(dir), tasksText());
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution a cleanup that fails after the merge is reported, not hidden', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', GOOD);
    const before = tip(dir);
    assert.equal(M.integrate(dir, 'demo', 'demo.one').ok, true);
    const r = M.merge(dir, 'demo', 'demo.one', {
      git: (args, cwd) => {
        if (args[0] === 'worktree' && args[1] === 'remove') throw new Error('worktree is locked');
        return git(args, cwd);
      },
      rmDir: () => {
        throw new Error('EBUSY: resource busy or locked');
      },
    });
    assert.equal(r.ok, true, JSON.stringify(r)); // the epic moved, so this is a warning
    assert.equal(count(dir, `${before}..bobbin/demo`), 1);
    assert.equal(r.tip, tip(dir));
    assert.equal(r.removedWorktree, false);
    assert.equal(r.cleanup.ok, false);
    assert.equal(r.cleanup.worktree, wt);
    assert.match(r.cleanup.message, /EBUSY/);
    assert.match(r.cleanup.message, /discard the story again/);
    assert.ok(fs.existsSync(wt));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution a clean merge carries no cleanup warning', () => {
  const dir = tempEpic();
  try {
    worker(dir, 'demo.one', GOOD);
    assert.equal(M.integrate(dir, 'demo', 'demo.one').ok, true);
    const r = M.merge(dir, 'demo', 'demo.one');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.cleanup, undefined);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution story discarded leaves none of its checkboxes ticked', () => {
  const dir = tempEpic();
  try {
    worker(dir, 'demo.one', GOOD);
    assert.equal(M.integrate(dir, 'demo', 'demo.one').ok, true);
    assert.equal(P.discard(dir, 'demo', 'demo.one').ok, true);
    assert.equal(epicTasks(dir), tasksText());
    assert.equal(count(dir, 'HEAD..bobbin/demo'), 0);
  } finally {
    cleanup(dir);
  }
});

test('@epic-test-tags @epic-execution after merge the next story rebases cleanly on the new tip', () => {
  const dir = tempEpic();
  try {
    worker(dir, 'demo.one', GOOD);
    worker(dir, 'demo.two', {'src/two/b.js': 'exports.b = 2;\n', 'test/two/b.test.js': "// @demo second story\n"});
    assert.equal(M.integrate(dir, 'demo', 'demo.one').ok, true);
    assert.equal(M.merge(dir, 'demo', 'demo.one').ok, true);
    const i = M.integrate(dir, 'demo', 'demo.two');
    assert.equal(i.ok, true, JSON.stringify(i));
    const m = M.merge(dir, 'demo', 'demo.two');
    assert.equal(m.ok, true, JSON.stringify(m));
    assert.doesNotMatch(epicTasks(dir), /\[ \]/);
  } finally {
    cleanup(dir);
  }
});

// --- commit-plan ------------------------------------------------------------------------

test('@epic-execution @commit-messages commitPlan commits valid edits under the change folder', () => {
  const dir = tempEpic();
  try {
    const epic = epicDir(dir);
    fs.writeFileSync(path.join(epic, 'openspec/changes/demo/tasks.md'), tasksText().replace('second of one', 'second, reworded'));
    fs.mkdirSync(path.join(epic, 'openspec/changes/demo/specs/x'), {recursive: true});
    fs.writeFileSync(path.join(epic, 'openspec/changes/demo/specs/x/spec.md'), '## ADDED\n');
    const before = tip(dir);
    const r = M.commitPlan(dir, 'demo');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.committed, true);
    assert.equal(count(dir, `${before}..bobbin/demo`), 1);
    assert.equal(git(['log', '-1', '--format=%s', 'bobbin/demo'], dir).trim(), 'docs(demo): edit plan');
    assert.equal(git(['status', '--porcelain'], epic).trim(), '');
    assert.match(git(['show', '--name-only', '--format=', 'bobbin/demo'], dir), /specs\/x\/spec\.md/);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution commitPlan refuses invalid stories and commits nothing', () => {
  const dir = tempEpic();
  try {
    const epic = epicDir(dir);
    fs.writeFileSync(path.join(epic, 'openspec/changes/demo/tasks.md'), tasksText().replace('Paths: src/two/**, test/two/**', 'Paths: nowhere/**'));
    const before = tip(dir);
    const r = M.commitPlan(dir, 'demo');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'stories');
    assert.ok(r.errors.length > 0);
    assert.equal(tip(dir), before);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution commitPlan refuses when a file outside the change folder is dirty', () => {
  const dir = tempEpic();
  try {
    const epic = epicDir(dir);
    fs.writeFileSync(path.join(epic, 'openspec/changes/demo/tasks.md'), tasksText().replace('second of one', 'reworded'));
    fs.writeFileSync(path.join(epic, 'src/one/stray.js'), 'x\n');
    const before = tip(dir);
    const r = M.commitPlan(dir, 'demo');
    assert.equal(r.ok, false);
    assert.equal(r.stage, 'outside');
    assert.deepEqual(r.files, ['src/one/stray.js']);
    assert.equal(tip(dir), before);
  } finally {
    cleanup(dir);
  }
});

// --- commit messages --------------------------------------------------------------------

const msgOf = (wt) => git(['log', '-1', '--format=%B'], wt);
const trailerCount = (m) => m.split('\n').filter((l) => l.startsWith('Story:')).length;

test('@commit-messages message without the trailer gets the story trailer', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', GOOD);
    const r = M.integrate(dir, 'demo', 'demo.one', {message: 'feat(demo): parse things'});
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(git(['log', '-1', '--format=%s'], wt).trim(), 'feat(demo): parse things');
    assert.match(msgOf(wt), /^Story: demo\.one$/m);
    assert.equal(trailerCount(msgOf(wt)), 1);
  } finally {
    cleanup(dir);
  }
});

test('@commit-messages message with its own trailers keeps them and adds the story trailer', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', GOOD);
    const r = M.integrate(dir, 'demo', 'demo.one', {message: 'feat(demo): parse things\n\nBody text.\n\nRefs: UP-12'});
    assert.equal(r.ok, true, JSON.stringify(r));
    const trailers = git(['log', '-1', '--format=%(trailers:only,unfold)'], wt).trim().split('\n');
    assert.deepEqual(trailers, ['Refs: UP-12', 'Story: demo.one']);
  } finally {
    cleanup(dir);
  }
});

test('@commit-messages wrong trailer in the message is dropped', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', GOOD);
    const r = M.integrate(dir, 'demo', 'demo.one', {message: 'feat(demo): parse things\n\nStory: demo.two'});
    assert.equal(r.ok, true, JSON.stringify(r));
    const m = msgOf(wt);
    assert.equal(trailerCount(m), 1);
    assert.match(m, /^Story: demo\.one$/m);
    assert.doesNotMatch(m, /demo\.two/);
  } finally {
    cleanup(dir);
  }
});

test('@commit-messages integrate without a message uses feat(change): title', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.one', GOOD);
    assert.equal(M.integrate(dir, 'demo', 'demo.one').ok, true);
    assert.equal(git(['log', '-1', '--format=%s'], wt).trim(), 'feat(demo): One');
  } finally {
    cleanup(dir);
  }
});

test('@commit-messages integrate of a fix story without a message uses fix(change): title', () => {
  const dir = tempEpic();
  try {
    const wt = worker(dir, 'demo.fix-1', {'src/one/f.js': 'exports.f = 1;\n'});
    const r = M.integrate(dir, 'demo', 'demo.fix-1');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(git(['log', '-1', '--format=%s'], wt).trim(), 'fix(demo): fix 1');
    assert.match(msgOf(wt), /^Story: demo\.fix-1$/m);
  } finally {
    cleanup(dir);
  }
});

test('@commit-messages commitPlan uses the given message, else docs(change): edit plan', () => {
  const dir = tempEpic();
  try {
    const epic = epicDir(dir);
    const file = path.join(epic, 'openspec/changes/demo/tasks.md');
    fs.writeFileSync(file, tasksText().replace('second of one', 'reworded'));
    assert.equal(M.commitPlan(dir, 'demo', {message: 'docs(demo): split story one'}).committed, true);
    assert.equal(git(['log', '-1', '--format=%s', 'bobbin/demo'], dir).trim(), 'docs(demo): split story one');
    fs.writeFileSync(file, tasksText().replace('second of one', 'reworded again'));
    assert.equal(M.commitPlan(dir, 'demo').committed, true);
    assert.equal(git(['log', '-1', '--format=%s', 'bobbin/demo'], dir).trim(), 'docs(demo): edit plan');
  } finally {
    cleanup(dir);
  }
});
