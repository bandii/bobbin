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

test('@scan.skill @setup-command.scan-hint every script call is node scan.js with a known subcommand', () => {
  const lines = text.split('\n').filter((l) => l.includes('scripts/scan.js') || l.includes('scripts/setup.js'));
  assert.ok(lines.length > 0);
  for (const l of lines) {
    assert.match(
      l,
      /node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/(scan\.js" (detect|try|validate)|setup\.js" check)\b/,
      l
    );
  }
  const bare = text
    .replace(/node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/scan\.js"/g, '')
    .replace(/node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/setup\.js"/g, '');
  assert.ok(!/(^|[^"])\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/(scan|setup)\.js/.test(bare));
});

test('@setup-command.scan-hint skill ends with the unlisted MCP servers hint', () => {
  assert.ok(text.includes('scripts/setup.js'));
  assert.ok(text.includes('--servers'));
  assert.ok(text.includes('unlisted'));
  assert.ok(text.includes('/bobbin:setup'));
  const procedure = text.slice(text.indexOf('## Procedure'), text.indexOf('## Writing the file'));
  assert.match(procedure, /8\. \*\*MCP hint\.\*\*/);
});

test('@scan.skill validate --stdin uses a quoted heredoc', () => {
  const lines = text.split('\n').filter((l) => l.includes('validate --stdin <<'));
  assert.ok(lines.length > 0);
  for (const l of lines) assert.ok(l.endsWith("<<'EOF'"), l);
});
