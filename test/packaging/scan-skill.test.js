'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const text = fs.readFileSync(
  path.join(__dirname, '..', '..', 'plugin', 'skills', 'bobbin-scan', 'SKILL.md'),
  'utf8'
).replace(/\r\n/g, '\n');

function frontmatter() {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  assert.ok(m, 'frontmatter present');
  return m[1];
}

test('@scan.skill frontmatter name is bobbin-scan', () => {
  assert.match(frontmatter(), /^name: bobbin-scan$/m);
});

test('@scan.skill description names /bobbin:setup and bobbin.yaml', () => {
  const d = /^description: (.*)$/m.exec(frontmatter());
  assert.ok(d, 'description present');
  assert.ok(d[1].includes('/bobbin:setup'));
  assert.ok(d[1].includes('bobbin.yaml'));
});

test('@scan.skill every script call is node scan.js with a known subcommand', () => {
  const lines = text.split('\n').filter((l) => l.includes('scripts/scan.js'));
  assert.ok(lines.length > 0);
  for (const l of lines) {
    assert.match(l, /node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/scan\.js" (detect|try|validate)\b/, l);
  }
  assert.ok(!/(^|[^"])\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/scan\.js/.test(text.replace(/node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/scan\.js"/g, '')));
});

test('@scan.skill validate --stdin uses a quoted heredoc', () => {
  const lines = text.split('\n').filter((l) => l.includes('validate --stdin <<'));
  assert.ok(lines.length > 0);
  for (const l of lines) assert.ok(l.endsWith("<<'EOF'"), l);
});
