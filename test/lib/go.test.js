'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {git} = require('../../plugin/lib/git.js');
const {nextStep, listChanges} = require('../../plugin/lib/go.js');

const YAML = `components:
  all:
    paths: ["**"]
    tests: none
`;

const TASKS = (tick, paths = 'Paths: src/**\n') => `# Tasks

## 1. Parser
Story: parser
${paths}Acceptance: ok

- [${tick ? 'x' : ' '}] 1.1 parse
`;

function tempHome(t, skills = []) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'go-home-')));
  t.after(() => fs.rmSync(home, {recursive: true, force: true}));
  for (const s of skills) {
    fs.mkdirSync(path.join(home, '.claude', 'skills', s), {recursive: true});
    fs.writeFileSync(path.join(home, '.claude', 'skills', s, 'SKILL.md'), '# s\n');
  }
  return home;
}

// A committed repo; `changes` maps a name to its tasks.md text (null: no tasks.md).
function repoWith(t, changes) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'go-repo-')));
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  git(['config', 'commit.gpgsign', 'false'], repo);
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), YAML);
  fs.writeFileSync(path.join(repo, '.gitignore'), '.bobbin/\n');
  fs.mkdirSync(path.join(repo, 'openspec', 'changes', 'archive'), {recursive: true});
  fs.writeFileSync(path.join(repo, 'openspec', 'changes', 'archive', '.gitkeep'), '');
  for (const [name, tasks] of Object.entries(changes)) {
    const dir = path.join(repo, 'openspec', 'changes', name);
    fs.mkdirSync(dir, {recursive: true});
    fs.writeFileSync(path.join(dir, 'proposal.md'), '# p\n');
    if (tasks !== null) fs.writeFileSync(path.join(dir, 'tasks.md'), tasks);
  }
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  return repo;
}

// Creates bobbin/<change> with its tasks.md replaced by `tasks`, and a work file.
function epic(repo, change, tasks) {
  git(['branch', `bobbin/${change}`], repo);
  const wt = path.join(os.tmpdir(), `go-epic-${process.pid}-${Date.now()}-${change}`);
  git(['worktree', 'add', '-q', wt, `bobbin/${change}`], repo);
  fs.writeFileSync(path.join(wt, 'work.txt'), 'work\n');
  fs.writeFileSync(path.join(wt, 'openspec', 'changes', change, 'tasks.md'), tasks);
  git(['add', '-A'], wt);
  git(['commit', '-q', '-m', 'story'], wt);
  git(['worktree', 'remove', '--force', wt], repo);
}

const step = (repo, change, home) => nextStep(repo, change, {home, env: {}}); // env: {} ignores a real CLAUDE_CONFIG_DIR

test('@guided-flow row 1: no tasks.md gives propose, with skills', (t) => {
  const repo = repoWith(t, {demo: null});
  const r = step(repo, 'demo', tempHome(t, ['openspec-propose']));
  assert.equal(r.found, 'active');
  assert.equal(r.step, 'propose');
  assert.deepEqual(r.skills, {propose: true, archive: false});
  assert.deepEqual(r.epic, {exists: false, merged: false});
});

test('@guided-flow skills.propose is false when no SKILL.md exists in the checked folders', (t) => {
  const repo = repoWith(t, {demo: null});
  assert.deepEqual(step(repo, 'demo', tempHome(t)).skills, {propose: false, archive: false});
  // a skill in the repo's own .claude/skills counts
  fs.mkdirSync(path.join(repo, '.claude', 'skills', 'openspec-propose'), {recursive: true});
  fs.writeFileSync(path.join(repo, '.claude', 'skills', 'openspec-propose', 'SKILL.md'), '# s\n');
  assert.equal(step(repo, 'demo', tempHome(t)).skills.propose, true);
});

test('@guided-flow row 2: a ticked change without Paths lines gives stories', (t) => {
  const repo = repoWith(t, {demo: TASKS(true, '')});
  const r = step(repo, 'demo', tempHome(t));
  assert.equal(r.step, 'stories');
  assert.ok(r.errors.length > 0);
  assert.equal(r.skills, undefined);
});

test('@guided-flow row 2 comes before row 3: invalid stories that are uncommitted give stories', (t) => {
  const repo = repoWith(t, {demo: TASKS(false)});
  fs.writeFileSync(path.join(repo, 'openspec', 'changes', 'demo', 'tasks.md'), TASKS(false, ''));
  assert.equal(step(repo, 'demo', tempHome(t)).step, 'stories');
});

test('@guided-flow row 3: an edited tasks.md gives commit with the files', (t) => {
  const repo = repoWith(t, {demo: TASKS(false)});
  fs.appendFileSync(path.join(repo, 'openspec', 'changes', 'demo', 'tasks.md'), '\n- [ ] 1.2 more\n');
  const r = step(repo, 'demo', tempHome(t));
  assert.equal(r.step, 'commit');
  assert.deepEqual(r.uncommitted, ['openspec/changes/demo/tasks.md']);
});

test('@guided-flow row 3: an untracked new change folder gives commit', (t) => {
  const repo = repoWith(t, {});
  const dir = path.join(repo, 'openspec', 'changes', 'fresh');
  fs.mkdirSync(dir, {recursive: true});
  fs.writeFileSync(path.join(dir, 'tasks.md'), TASKS(false));
  fs.writeFileSync(path.join(dir, 'proposal.md'), '# p\n');
  const r = step(repo, 'fresh', tempHome(t));
  assert.equal(r.step, 'commit');
  assert.deepEqual(r.uncommitted, ['openspec/changes/fresh/proposal.md', 'openspec/changes/fresh/tasks.md']);
});

test('@guided-flow row 4: an unmerged epic with an unticked task gives run with resume', (t) => {
  const repo = repoWith(t, {demo: TASKS(false)});
  epic(repo, 'demo', TASKS(false));
  const r = step(repo, 'demo', tempHome(t));
  assert.equal(r.step, 'run');
  assert.equal(r.resume, true);
  assert.deepEqual(r.epic, {exists: true, merged: false});
});

test('@guided-flow row 5: an epic with all tasks ticked and the checkout unticked gives review', (t) => {
  const repo = repoWith(t, {demo: TASKS(false)});
  epic(repo, 'demo', TASKS(true));
  assert.equal(step(repo, 'demo', tempHome(t)).step, 'review');
});

test('@guided-flow row 6: an unticked checkout without an epic gives run, resume false', (t) => {
  const repo = repoWith(t, {demo: TASKS(false)});
  const r = step(repo, 'demo', tempHome(t));
  assert.equal(r.step, 'run');
  assert.equal(r.resume, false);
});

test('@guided-flow row 6: a merged epic with an unticked checkout gives run with resume', (t) => {
  const repo = repoWith(t, {demo: TASKS(false)});
  git(['branch', 'bobbin/demo'], repo);
  const r = step(repo, 'demo', tempHome(t));
  assert.equal(r.step, 'run');
  assert.equal(r.resume, true);
  assert.deepEqual(r.epic, {exists: true, merged: true});
});

test('@guided-flow row 7: a squash-merged epic (checkout ticked) gives archive-blocked', (t) => {
  const repo = repoWith(t, {demo: TASKS(false)});
  epic(repo, 'demo', TASKS(true));
  fs.writeFileSync(path.join(repo, 'openspec', 'changes', 'demo', 'tasks.md'), TASKS(true));
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'squash'], repo);
  const r = step(repo, 'demo', tempHome(t));
  assert.equal(r.step, 'archive-blocked');
  assert.match(r.problems.join('\n'), /branch bobbin\/demo is not merged/);
});

test('@guided-flow row 7: a leftover story worktree folder gives archive-blocked', (t) => {
  const repo = repoWith(t, {demo: TASKS(true)});
  fs.mkdirSync(path.join(repo, '.bobbin', 'worktrees', 'demo.x'), {recursive: true});
  const r = step(repo, 'demo', tempHome(t));
  assert.equal(r.step, 'archive-blocked');
  assert.match(r.problems.join('\n'), /demo\.x/);
});

test('@guided-flow row 8: a finished change gives archive, with skills', (t) => {
  const repo = repoWith(t, {demo: TASKS(true)});
  const r = step(repo, 'demo', tempHome(t, ['openspec-archive-change']));
  assert.equal(r.step, 'archive');
  assert.deepEqual(r.skills, {propose: false, archive: true});
});

test('@ownership-check-scope a step cmd that is a string gives config, not stories', (t) => {
  const repo = repoWith(t, {demo: TASKS(false)});
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), `components:
  all:
    paths: ["**"]
    tests: none
    story:
      - name: test
        cmd: node --test
`);
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'bad config'], repo);
  const r = step(repo, 'demo', tempHome(t));
  assert.equal(r.step, 'config');
  assert.ok(r.errors.length > 0);
  assert.equal(r.errors[0].code, 'shell-string');
});

test('@ownership-check-scope an unowned tracked file on a merged, ticked change gives archive', (t) => {
  const repo = repoWith(t, {demo: TASKS(true, 'Paths: src/**\n')});
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), `components:
  app:
    paths: ["src/**"]
    tests: none
`);
  fs.writeFileSync(path.join(repo, 'stray.txt'), 'x\n');
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'unowned file'], repo);
  git(['branch', 'bobbin/demo'], repo);
  const r = step(repo, 'demo', tempHome(t));
  assert.equal(r.step, 'archive');
});

test('@ownership-check-scope a ticked change whose story path left bobbin.yaml gives archive', (t) => {
  const repo = repoWith(t, {demo: TASKS(true, 'Paths: src/**, docs/design.md\n')});
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), `components:
  app:
    paths: ["src/**"]
    tests: none
`);
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'drop docs component'], repo);
  assert.equal(step(repo, 'demo', tempHome(t)).step, 'archive');
});

test('@ownership-check-scope an unticked change with a story path outside bobbin.yaml gives stories', (t) => {
  const repo = repoWith(t, {demo: TASKS(false, 'Paths: src/**, docs/design.md\n')});
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), `components:
  app:
    paths: ["src/**"]
    tests: none
`);
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'drop docs component'], repo);
  const r = step(repo, 'demo', tempHome(t));
  assert.equal(r.step, 'stories');
  assert.equal(r.errors[0].code, 'path-outside-components');
});

test('@guided-flow an archived folder gives found archived, a missing change gives unknown', (t) => {
  const repo = repoWith(t, {});
  fs.mkdirSync(path.join(repo, 'openspec', 'changes', 'archive', '2026-01-01-demo'), {recursive: true});
  const a = step(repo, 'demo', tempHome(t));
  assert.equal(a.found, 'archived');
  assert.equal(a.archivedAs, 'openspec/changes/archive/2026-01-01-demo');
  assert.equal(a.step, null);
  const u = step(repo, 'nothing', tempHome(t));
  assert.equal(u.found, 'unknown');
  assert.equal(u.step, null);
});

test('@guided-flow nextStep changes no file', (t) => {
  const repo = repoWith(t, {demo: TASKS(false)});
  epic(repo, 'demo', TASKS(true));
  fs.writeFileSync(path.join(repo, 'stray.txt'), 'x\n');
  const before = git(['status', '--porcelain'], repo);
  step(repo, 'demo', tempHome(t));
  assert.equal(git(['status', '--porcelain'], repo), before);
});

test('@lessons-learned a change at the archive step returns its parked lines', (t) => {
  const repo = repoWith(t, {demo: TASKS(true)});
  const line = '- [testing] run the suite first (demo, 2026-12-22)';
  fs.mkdirSync(path.join(repo, '.bobbin', 'lessons'), {recursive: true});
  fs.writeFileSync(path.join(repo, '.bobbin', 'lessons', 'demo.md'), `${line}\n`);
  const r = step(repo, 'demo', tempHome(t));
  assert.equal(r.step, 'archive');
  assert.deepEqual(r.parkedLessons, [line]);
});

test('@lessons-learned a change at the run step returns [] without a parked file', (t) => {
  const repo = repoWith(t, {demo: TASKS(false)});
  const r = step(repo, 'demo', tempHome(t));
  assert.equal(r.step, 'run');
  assert.deepEqual(r.parkedLessons, []);
});

test('@lessons-learned an unknown or archived change has no parkedLessons', (t) => {
  const repo = repoWith(t, {});
  fs.mkdirSync(path.join(repo, 'openspec', 'changes', 'archive', '2026-01-01-old'), {recursive: true});
  assert.equal('parkedLessons' in step(repo, 'nothing', tempHome(t)), false);
  assert.equal('parkedLessons' in step(repo, 'old', tempHome(t)), false);
});

const PLAN = 'Safe to compact: the plan is written. Continue with /bobbin:go demo';
const REVIEW = 'Safe to compact: the epic is ready for review. Continue with /bobbin:go demo';
const report = (repo) => path.join(repo, 'openspec', 'changes', 'demo', 'bobbin-report.md');
const edit = (repo) => fs.appendFileSync(path.join(repo, 'openspec', 'changes', 'demo', 'tasks.md'), '\n- [ ] 1.2 more\n');

// One repo per step, each with the change "demo".
function atStep(t) {
  const commit = repoWith(t, {demo: TASKS(false)});
  edit(commit);
  const review = repoWith(t, {demo: TASKS(false)});
  epic(review, 'demo', TASKS(true));
  return {
    commit,
    review,
    propose: repoWith(t, {demo: null}),
    stories: repoWith(t, {demo: TASKS(false, '')}),
    run: repoWith(t, {demo: TASKS(false)}),
    archive: repoWith(t, {demo: TASKS(true)}),
  };
}

test('@compact-between-steps only commit and review have a pause line', (t) => {
  const repos = atStep(t);
  const home = tempHome(t);
  for (const [name, repo] of Object.entries(repos)) {
    const r = step(repo, 'demo', home);
    assert.equal(r.step, name);
    assert.equal(r.pauseLine, {commit: PLAN, review: REVIEW}[name], name);
    assert.equal('pauseLine' in r, name === 'commit' || name === 'review', name);
  }
});

test('@compact-between-steps compact false gives the short line', (t) => {
  const off = `${YAML}compact: false\n`;
  const commit = repoWith(t, {demo: TASKS(false)});
  const review = repoWith(t, {demo: TASKS(false)});
  epic(review, 'demo', TASKS(true));
  for (const repo of [commit, review]) {
    fs.writeFileSync(path.join(repo, 'bobbin.yaml'), off);
    git(['add', '-A'], repo);
    git(['commit', '-q', '-m', 'compact off'], repo);
  }
  edit(commit);
  for (const [name, repo] of Object.entries({commit, review})) {
    const r = step(repo, 'demo', tempHome(t));
    assert.equal(r.step, name);
    assert.equal(r.pauseLine, 'Continue with /bobbin:go demo');
  }
});

test('@compact-between-steps a saved report does not ask for a commit', (t) => {
  const {commit, review, run, archive} = atStep(t);
  const home = tempHome(t);
  for (const [name, repo] of Object.entries({review, run, archive})) {
    fs.writeFileSync(report(repo), 'report\n');
    assert.equal(step(repo, 'demo', home).step, name);
    // a committed report that was saved again
    git(['add', '-A'], repo);
    git(['commit', '-q', '-m', 'report'], repo);
    fs.appendFileSync(report(repo), 'more\n');
    assert.equal(step(repo, 'demo', home).step, name);
  }
  // other files still ask for a commit, and the report is not named
  fs.writeFileSync(report(commit), 'report\n');
  const r = step(commit, 'demo', home);
  assert.equal(r.step, 'commit');
  assert.deepEqual(r.uncommitted, ['openspec/changes/demo/tasks.md']);
});

test('@compact-between-steps savedReport tells whether the file exists', (t) => {
  const repos = atStep(t);
  const home = tempHome(t);
  for (const name of ['review', 'archive']) {
    assert.equal(step(repos[name], 'demo', home).savedReport, false, name);
    fs.writeFileSync(report(repos[name]), 'report\n');
    assert.equal(step(repos[name], 'demo', home).savedReport, true, name);
  }
  for (const name of ['commit', 'propose', 'stories', 'run']) {
    assert.equal('savedReport' in step(repos[name], 'demo', home), false, name);
  }
});

test('@guided-flow listChanges lists active changes with their steps', (t) => {
  const repo = repoWith(t, {a: null, b: TASKS(true)});
  assert.deepEqual(listChanges(repo, {home: tempHome(t)}), [
    {change: 'a', step: 'propose'},
    {change: 'b', step: 'archive'},
  ]);
});
