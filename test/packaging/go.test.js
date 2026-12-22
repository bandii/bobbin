'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const text = fs.readFileSync(path.join(__dirname, '..', '..', 'plugin', 'commands', 'go.md'), 'utf8');
const front = (text.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';

test('@guided-flow the frontmatter has a description and the argument hint', () => {
  const desc = front.match(/^description:\s*(.+)$/m);
  assert.ok(desc && desc[1].trim().length > 10);
  assert.match(front, /^argument-hint: \[change \| file \| text\]\s*$/m);
});

test('@guided-flow the body names the script, skills, steps and tools', () => {
  const names = [
    'scripts/go.js', 'openspec-propose', 'bobbin:planning', 'bobbin:conductor', 'openspec-archive-change',
    'propose', 'stories', 'commit', 'run', 'review', 'archive-blocked', 'archive',
    'report.js', '--save', 'AskUserQuestion',
  ];
  assert.deepEqual(names.filter((n) => !text.includes(n)), []);
});

test('@guided-flow the body has no git write command line', () => {
  assert.doesNotMatch(text, /git (commit|merge|push|worktree)/);
  assert.match(text, /no `commit`, `merge`, `push` or `worktree`/);
});

test('@guided-flow @go-asks-instead-of-stopping the loop asks and runs steps once', () => {
  for (const s of ['I committed, continue here', 'Stop, I start a fresh session', 'I merged it, archive now', 'at most once per call', 'then check again'.replace('then ', '')]) {
    assert.ok(text.includes(s), s);
  }
  assert.ok(!text.includes('owns the rest of the session'));
});

test('@guided-flow @go-asks-instead-of-stopping the cleanup step is described', () => {
  for (const s of ['scripts/epic.js', 'cleanup', '--dry-run', '--force', 'Remove them anyway', 'It was squash-merged, clean up and archive']) {
    assert.ok(text.includes(s), s);
  }
  assert.match(text, /no `commit`, `merge`, `push` or `worktree`/);
  assert.doesNotMatch(text, /git (commit|merge|push|worktree)/);
});

test('@lessons-learned the archive row asks about parked lessons before the report and archive', () => {
  const row = text.split(/\r?\n/).find((l) => l.startsWith('| `archive` |')) || '';
  for (const s of ['parkedLessons', 'epic.js', 'lessons', '--clear', 'openspec/lessons.md']) {
    assert.ok(row.includes(s), s);
  }
  assert.ok(row.indexOf('parkedLessons') < row.indexOf('report.js'));
  assert.ok(row.indexOf('parkedLessons') < row.indexOf('openspec-archive-change'));
});

test('@ownership-check-scope go.md names the config step and ends the call on it', () => {
  const row = text.split(/\r?\n/).find((l) => l.startsWith('| `config` |')) || '';
  assert.ok(row.includes('bobbin.yaml') && row.includes('/bobbin:setup') && row.includes('errors'));
  assert.match(text, /Steps that end the call: `config`/);
  const archive = text.split(/\r?\n/).find((l) => l.startsWith('| `archive` |')) || '';
  assert.ok(archive.includes('stories cannot change `openspec/lessons.md` and setup warns about it'));
  assert.doesNotMatch(text, /would stop the next run/);
});

test('@lessons-learned the rules say parked lessons do not block the archive', () => {
  assert.match(text, /Parked lessons never stop the archive/);
  assert.match(text, /headless call leaves them parked and says so/);
});

test('@setup-without-installer the missing skills section points to /bobbin:setup, not the installer', () => {
  const section = (text.match(/## Missing skills\r?\n([\s\S]*?)(?=\r?\n## |$)/) || [])[1] || '';
  assert.ok(section.includes('/bobbin:setup'));
  assert.ok(section.includes('openspec-propose'));
  assert.ok(section.includes('openspec-archive-change'));
  assert.doesNotMatch(text, /installer/i);
  assert.ok(!text.includes('install --check'));
});
