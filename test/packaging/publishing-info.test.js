'use strict';
// The claims of docs/privacy-and-safety.md and the help in the README and the quick start.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const PRIVACY_REL = 'docs/privacy-and-safety.md';
const ISSUES = 'https://github.com/bandii/bobbin/issues';

function jsFiles(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return jsFiles(full);
    return e.name.endsWith('.js') ? [full] : [];
  });
}

test('@publishing-info the privacy file names the hooks and what it reads and sends', () => {
  const doc = read(PRIVACY_REL);
  const {hooks} = JSON.parse(read('plugin/hooks/hooks.json'));
  const scripts = Object.values(hooks).flat().flatMap((m) => m.hooks)
    .flatMap((h) => h.args || []).map((a) => path.posix.basename(a));
  assert.ok(scripts.length > 0);
  for (const name of [...scripts, '/bobbin:report', '~/.claude/projects', '.bobbin/', 'npm', 'OPENSPEC_TELEMETRY']) {
    assert.ok(doc.includes(name), `${PRIVACY_REL} does not name ${name}`);
  }
});

test('@publishing-info no plugin code opens a network connection', () => {
  const loads = /(?:\brequire\s*\(|\bimport\s*\(|\bfrom\s|\bimport\s)\s*["'`](?:node:)?(?:https?|http2|net|tls|dgram|dns)(?:\/[^"'`]*)?["'`]/;
  const files = jsFiles(path.join(ROOT, 'plugin'));
  assert.ok(files.some((f) => f.endsWith('js-yaml.js')), 'the bundled js-yaml is part of the check');
  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(code, loads, `${file} loads a network module`);
    assert.doesNotMatch(code, /\bfetch\s*\(/, `${file} calls fetch`);
  }
});

test('@publishing-info the README links the privacy file before the first install command', () => {
  const readme = read('README.md');
  const link = readme.indexOf(`](${PRIVACY_REL})`);
  const command = readme.indexOf('claude plugin');
  assert.ok(link >= 0, 'no link to the privacy file');
  assert.ok(command >= 0, 'no claude plugin command');
  assert.ok(link < command, 'the link comes after the first install command');
});

test('@publishing-info the README has three example prompts and the issue page', () => {
  const readme = read('README.md');
  for (const text of ['/bobbin:setup', '/bobbin:go "export orders as CSV"', '/bobbin:run add-csv-export', ISSUES]) {
    assert.ok(readme.includes(text), `README.md does not have ${text}`);
  }
});

test('@publishing-info every relative link points to an existing file', () => {
  for (const rel of ['README.md', 'docs/quick-start.md', PRIVACY_REL]) {
    for (const [, target] of read(rel).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(target)) continue;
      const file = path.join(ROOT, path.dirname(rel), target.split('#')[0]);
      assert.ok(fs.existsSync(file), `${rel} links to missing ${target}`);
    }
  }
});

test('@publishing-info the quick start has a troubleshooting section before Next', () => {
  const doc = read('docs/quick-start.md');
  const start = doc.indexOf('\n## Troubleshooting');
  const end = doc.indexOf('\n## Next');
  assert.ok(start >= 0 && end > start, 'no Troubleshooting section before Next');
  const section = doc.slice(start, end);
  for (const text of ['/bobbin:setup', 'Paths:', '.claude/settings.json', 'missing']) {
    assert.ok(section.includes(text), `Troubleshooting does not name ${text}`);
  }
});
