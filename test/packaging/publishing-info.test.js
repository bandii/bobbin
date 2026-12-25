'use strict';
// The claims of docs/privacy-and-safety.md.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const PRIVACY_REL = 'docs/privacy-and-safety.md';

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

test('@add-opencode-support the privacy file says what the OpenCode idle hook reads and keeps', () => {
  const section = read(PRIVACY_REL).split('## The OpenCode package')[1].split('\n## ')[0];
  for (const name of ['experimental.idle', 'session ID', 'last assistant message', '.bobbin/gate/', 'model provider']) {
    assert.ok(section.includes(name), `${PRIVACY_REL} does not name ${name} for OpenCode`);
  }
});

test('@add-opencode-support the privacy file says what the OpenCode prompt hook sees and replaces', () => {
  const section = read(PRIVACY_REL).split('## The OpenCode package')[1].split('\n## ')[0];
  const hook = section.split('**What the prompt hook sees.**')[1];
  assert.ok(hook, `${PRIVACY_REL} does not describe the OpenCode prompt hook`);
  for (const name of ['session ID', 'prompt text', 'metadata', 'replaced', 'archive skill', 'model provider']) {
    assert.ok(hook.includes(name), `${PRIVACY_REL} does not name ${name} for the prompt hook`);
  }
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
