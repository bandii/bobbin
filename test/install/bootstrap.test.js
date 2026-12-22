'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const INSTALL = path.join(__dirname, '..', '..', 'install');
const ps1 = fs.readFileSync(path.join(INSTALL, 'install.ps1'), 'utf8');
const sh = fs.readFileSync(path.join(INSTALL, 'install.sh'), 'utf8');

test('both bootstraps understand --check and --yes', () => {
  for (const text of [ps1, sh]) {
    assert.match(text, /--check/);
    assert.match(text, /--yes/);
  }
});

test('both bootstraps pass every argument on to install.js', () => {
  assert.match(ps1, /& node \(Join-Path \$PSScriptRoot 'install\.js'\) @args/);
  assert.match(sh, /exec node "\$ROOT\/install\/install\.js" "\$@"/);
});

test('the minimum Node.js version is read from tested-versions.json, not hard-coded', () => {
  for (const text of [ps1, sh]) {
    assert.match(text, /tested-versions\.json/);
    assert.doesNotMatch(text, /\b22\.\d+/);
  }
});

// sh on PATH, or Git for Windows' sh next to git.exe.
function findSh() {
  if (spawnSync('sh', ['-c', 'exit 0']).status === 0) return 'sh';
  if (process.platform !== 'win32') return null;
  const where = spawnSync('where', ['git'], { encoding: 'utf8' });
  for (const git of (where.stdout || '').split(/\r?\n/).filter(Boolean)) {
    const sh = path.join(path.dirname(path.dirname(git)), 'bin', 'sh.exe');
    if (fs.existsSync(sh)) return sh;
  }
  return null;
}
const SH = findSh();

test('install.sh is valid POSIX sh [any-os]', { skip: !SH && 'no sh found' }, () => {
  const r = spawnSync(SH, ['-n', path.join(INSTALL, 'install.sh')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('install.ps1 parses [windows]', { skip: process.platform !== 'win32' && 'Windows only' }, () => {
  const file = path.join(INSTALL, 'install.ps1').replace(/'/g, "''");
  const script = `$e=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${file}',[ref]$null,[ref]$e);if($e.Count){$e|%{$_.Message};exit 1}`;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
