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

test('@compact-between-steps the command names pauseLine and savedReport', () => {
  for (const s of ['pauseLine', 'savedReport']) assert.ok(text.includes(s), s);
  const row = (step) => text.split(/\r?\n/).find((l) => l.startsWith(`| \`${step}\` |`)) || '';
  for (const step of ['commit', 'review']) {
    assert.ok(row(step).includes('`pauseLine` as the last line'), step);
    assert.ok(!row(step).includes('AskUserQuestion'), step);
  }
  const review = row('review');
  assert.ok(review.indexOf('--save') > -1 && review.indexOf('--save') < review.indexOf('pauseLine'));
  assert.ok(row('archive').includes('`savedReport` is false'));
  assert.doesNotMatch(text, /I committed, continue here|I merged it, archive now/);
});

test('@guided-flow @go-asks-instead-of-stopping the cleanup step is described', () => {
  for (const s of ['scripts/epic.js', 'cleanup', '--dry-run', '--force', 'Remove them anyway', 'It was squash-merged, clean up and archive']) {
    assert.ok(text.includes(s), s);
  }
  assert.match(text, /no `commit`, `merge`, `push` or `worktree`/);
  assert.doesNotMatch(text, /git (commit|merge|push|worktree)/);
});
