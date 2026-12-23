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

// Skills, commands and the agent file are instructions Bobbin gives Claude, so they count as shipped code.
function mdFiles(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return mdFiles(full);
    return e.name.endsWith('.md') ? [full] : [];
  });
}

test('@publishing-info the privacy file names the hooks and what it reads and sends', () => {
  const doc = read(PRIVACY_REL);
  const {hooks} = JSON.parse(read('plugin/hooks/hooks.json'));
  const scripts = Object.values(hooks).flat().flatMap((m) => m.hooks)
    .flatMap((h) => h.args || []).map((a) => path.posix.basename(a));
  assert.ok(scripts.length > 0);
  for (const name of [...scripts, '/bobbin:report', '~/.claude/projects', '.bobbin/', 'npm',
    'OPENSPEC_TELEMETRY', 'DO_NOT_TRACK', 'setx', '# bobbin: telemetry opt-out']) {
    assert.ok(doc.includes(name), `${PRIVACY_REL} does not name ${name}`);
  }
});

test('@publishing-info the privacy file states that there is no telemetry', () => {
  const doc = read(PRIVACY_REL);
  assert.match(doc, /\*\*No telemetry[^*]*\*\*/, `${PRIVACY_REL} has no plain no-telemetry statement`);
  // Anthropic is the service the user already chose; the doc must keep the two apart.
  assert.match(doc, /^### Third parties$/m, `${PRIVACY_REL} does not list the third parties on their own`);
  assert.match(doc, /^### Anthropic$/m, `${PRIVACY_REL} does not say what goes to Anthropic`);
  assert.ok(doc.includes('test/packaging/publishing-info.test.js'), `${PRIVACY_REL} does not name the test that checks the claim`);
});

test('@publishing-info no plugin or installer code opens a network connection', () => {
  const loads = /(?:\brequire\s*\(|\bimport\s*\(|\bfrom\s|\bimport\s)\s*["'`](?:node:)?(?:https?|http2|net|tls|dgram|dns)(?:\/[^"'`]*)?["'`]/;
  const files = [...jsFiles(path.join(ROOT, 'plugin')), ...jsFiles(path.join(ROOT, 'install'))];
  assert.ok(files.some((f) => f.endsWith('js-yaml.js')), 'the bundled js-yaml is part of the check');
  assert.ok(files.some((f) => f.endsWith('install.js')), 'the installer is part of the check');
  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(code, loads, `${file} loads a network module`);
    assert.doesNotMatch(code, /\bfetch\s*\(/, `${file} calls fetch`);
    assert.doesNotMatch(code, /\b(?:XMLHttpRequest|WebSocket|EventSource)\b/, `${file} opens a network connection`);
  }
});

test('@publishing-info no shipped code runs a program that sends data out', () => {
  // The guards block these for workers; this pins that Bobbin's own code never runs them either.
  const callsOut = /\b(?:curl|wget|Invoke-WebRequest|Invoke-RestMethod|Start-BitsTransfer)\b/;
  const gitOverTheWire = /\bgit\b[^\n]{0,40}\b(?:push|fetch|pull|clone|ls-remote)\b/;
  const code = [
    ...jsFiles(path.join(ROOT, 'plugin')),
    ...jsFiles(path.join(ROOT, 'install')),
    path.join(ROOT, 'install', 'install.sh'),
    path.join(ROOT, 'install', 'install.ps1'),
  ];
  for (const file of code) {
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, callsOut, `${file} runs a download or upload program`);
    assert.doesNotMatch(text, gitOverTheWire, `${file} runs a git command that reaches a remote`);
  }
  // The skills, commands and the agent file name the git commands they forbid, so only the
  // download tools are checked there: no instruction may tell Claude to send something out.
  for (const file of mdFiles(path.join(ROOT, 'plugin'))) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), callsOut, `${file} tells Claude to run a download or upload program`);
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
