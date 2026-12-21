'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const text = fs.readFileSync(path.join(__dirname, '..', '..', 'plugin', 'commands', 'setup.md'), 'utf8');
const front = (text.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';

test('@setup-command.command the frontmatter has a real description', () => {
  const desc = front.match(/^description:\s*(.+)$/m);
  assert.ok(desc && desc[1].trim().length > 10);
  assert.doesNotMatch(desc[1], /placeholder/i);
});

test('@setup-command.command the body names the script, commands, skills and tools', () => {
  const names = [
    'scripts/setup.js', 'check', 'prepare', '--servers', 'openspec init --tools claude',
    'install.ps1', 'install.sh', 'bobbin:bobbin-scan', '.claude/settings.json',
    '/bobbin:go', '/bobbin:run', '/bobbin:report', 'claude plugin update bobbin', 'AskUserQuestion',
  ];
  assert.deepEqual(names.filter((n) => !text.includes(n)), []);
  assert.doesNotMatch(text, /placeholder/i);
});

test('@setup-command.command the body gives the IDE MCP hint', () => {
  assert.ok(text.includes('claude mcp add'));
  assert.ok(text.includes('JetBrains'));
  assert.ok(!text.includes('server:'));
});

test('@agent-notes.texts the permissions section asks for a Skill rule per skill in the notes', () => {
  const section = text.slice(text.indexOf('## 6. Permissions'), text.indexOf('## 7. Summary'));
  assert.ok(section.includes('`Skill(<name>)`'));
  assert.ok(section.includes('`notes`'));
  assert.match(section, /Setup does not find these names itself/);
});

test('@setup-command.command the body has no git write command line', () => {
  assert.doesNotMatch(text, /git (commit|merge|push|worktree)/);
  assert.match(text, /no `commit`, `merge`, `push` or `worktree`/);
});
