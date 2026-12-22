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

test('@setup-without-installer the body names no installer and gives the pages and rules', () => {
  assert.doesNotMatch(text, /install\.ps1|install\.sh|installer/);
  for (const n of ['tested-versions.json', 'https://git-scm.com/downloads', 'https://nodejs.org/en/download', 'sudo']) {
    assert.ok(text.includes(n), n);
  }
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

test('@setup-command the body gives the IDE MCP hint', () => {
  assert.ok(text.includes('claude mcp add'));
  assert.ok(text.includes('JetBrains'));
  assert.ok(!text.includes('server:'));
});

test('@agent-notes the permissions section asks for a Skill rule per skill in the notes', () => {
  const section = text.slice(text.indexOf('## 6. Permissions'), text.indexOf('## 7. Summary'));
  assert.ok(section.includes('`Skill(<name>)`'));
  assert.ok(section.includes('`notes`'));
  assert.match(section, /Setup does not find these names itself/);
});

test('@lessons-learned the body offers the lessons rule and says what a decline means', () => {
  assert.ok(text.includes('lessonsRule'));
  assert.ok(text.includes('openspec/lessons.md'));
  assert.match(text, /OpenSpec's skills will not read the memo, while the planning step still does|OpenSpec's skills will not read the memo `openspec\/lessons\.md`, while the planning step still does/);
});

test('@ownership-check-scope setup.md shows config.warnings and says stories cannot change unowned files', () => {
  assert.ok(text.includes('config.warnings'));
  assert.match(text, /stories cannot change unowned files/);
});

test('@setup-command the body has no git write command line', () => {
  assert.doesNotMatch(text, /git (commit|merge|push|worktree)/);
  assert.match(text, /no `commit`, `merge`, `push` or `worktree`/);
});
