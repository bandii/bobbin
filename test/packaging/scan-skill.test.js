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

test('@scan frontmatter name is bobbin-scan', () => {
  assert.match(frontmatter(), /^name: bobbin-scan$/m);
});

test('@scan description names /bobbin:setup and bobbin.yaml', () => {
  const d = /^description: (.*)$/m.exec(frontmatter());
  assert.ok(d, 'description present');
  assert.ok(d[1].includes('/bobbin:setup'));
  assert.ok(d[1].includes('bobbin.yaml'));
});

test('@scan @setup-command every script call is node scan.js with a known subcommand', () => {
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

test('@scan-merged-validate validate uses a scratch file', () => {
  assert.match(text, /`\.bobbin\/scan\/bobbin\.yaml` with the Write tool/);
  assert.ok(text.includes('scripts/scan.js" validate --file .bobbin/scan/bobbin.yaml`'));
  assert.ok(!text.includes('--stdin'));
  assert.ok(!text.includes("<<'EOF'"));
});
