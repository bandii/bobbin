'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const text = fs.readFileSync(path.join(__dirname, '..', '..', 'plugin', 'commands', 'go.md'), 'utf8');
const front = (text.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';

test('@guided-flow.command the frontmatter has a description and the argument hint', () => {
  const desc = front.match(/^description:\s*(.+)$/m);
  assert.ok(desc && desc[1].trim().length > 10);
  assert.match(front, /^argument-hint: \[change \| file \| text\]\s*$/m);
});

test('@guided-flow.command the body names the script, skills, steps and tools', () => {
  const names = [
    'scripts/go.js', 'openspec-propose', 'bobbin:planning', 'bobbin:conductor', 'openspec-archive-change',
    'propose', 'stories', 'commit', 'run', 'review', 'archive-blocked', 'archive',
    'report.js', '--save', 'AskUserQuestion',
  ];
  assert.deepEqual(names.filter((n) => !text.includes(n)), []);
});

test('@guided-flow.command the body has no git write command line', () => {
  assert.doesNotMatch(text, /git (commit|merge|push|worktree)/);
  assert.match(text, /no `commit`, `merge`, `push` or `worktree`/);
});

test('@guided-flow.command @go-asks-instead-of-stopping.command the loop asks and runs steps once', () => {
  for (const s of ['I committed, continue here', 'Stop, I start a fresh session', 'I merged it, archive now', 'at most once per call', 'then check again'.replace('then ', '')]) {
    assert.ok(text.includes(s), s);
  }
  assert.ok(!text.includes('owns the rest of the session'));
});

test('@guided-flow.command @go-asks-instead-of-stopping.command the cleanup step is described', () => {
  for (const s of ['scripts/epic.js', 'cleanup', '--dry-run', '--force', 'Remove them anyway', 'It was squash-merged, clean up and archive']) {
    assert.ok(text.includes(s), s);
  }
  assert.match(text, /no `commit`, `merge`, `push` or `worktree`/);
  assert.doesNotMatch(text, /git (commit|merge|push|worktree)/);
});
