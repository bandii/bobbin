'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const text = fs.readFileSync(path.join(__dirname, '..', '..', 'plugin', 'commands', 'setup.md'), 'utf8');
const front = (text.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';

test('@setup-command the frontmatter has a real description', () => {
  const desc = front.match(/^description:\s*(.+)$/m);
  assert.ok(desc && desc[1].trim().length > 10);
  assert.doesNotMatch(desc[1], /placeholder/i);
});

test('@setup-command @setup-without-installer the body names the script, commands, skills and tools', () => {
  const names = [
    'scripts/setup.js', 'check', 'prepare', '--servers', 'openspec init --tools claude',
    'bobbin:bobbin-scan', '.claude/settings.json',
    '/bobbin:go', '/bobbin:run', '/bobbin:report', 'claude plugin update bobbin@<marketplace>', 'AskUserQuestion',
  ];
  assert.deepEqual(names.filter((n) => !text.includes(n)), []);
  assert.doesNotMatch(text, /placeholder/i);
});

test('@setup-without-installer every openspec init in the body is the fix of openspec-skills', (t) => {
  const {checkSetup} = require('../../plugin/lib/setup.js');
  const home = fs.mkdtempSync(path.join(require('os').tmpdir(), 'setup-pk-'));
  t.after(() => fs.rmSync(home, {recursive: true, force: true}));
  const r = checkSetup(home, {home, env: {}, run: () => ({ok: true, stdout: '99.0.0', stderr: ''})});
  const fix = r.machine.find((m) => m.id === 'openspec-skills').fix;
  assert.ok(text.includes(fix));
  const inits = text.match(/openspec init[^`]*/g) || [];
  assert.ok(inits.length > 0);
  for (const i of inits) assert.match(i, /--scope global/);
});

const section = (n) => text.split(/^(?=## )/m).find((s) => s.startsWith(`## ${n}. `)) || '';

test('@setup-standalone-openspec section 1 stops only for git and node', () => {
  assert.ok(!text.includes('When `machineReady` is false'));
  const stop = section(1).split(/\r?\n/).find((l) => /too-old/.test(l)) || '';
  for (const n of ['`git`', '`node`', 'section 2']) assert.ok(stop.includes(n), n);
});

test('@setup-standalone-openspec section 2 covers an older standalone CLI', () => {
  const names = ['openspec version', 'standalone', 'openspec install <tested version>', 'second copy', 'PATH'];
  assert.deepEqual(names.filter((n) => !section(2).includes(n)), []);
});

test('@setup-command the body has no git write command line', () => {
  assert.doesNotMatch(text, /git (commit|merge|push|worktree)/);
  assert.match(text, /no `commit`, `merge`, `push` or `worktree`/);
});
