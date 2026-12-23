'use strict';
// The telemetry opt-out that setup offers: what it reports, and what it writes after a yes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { telemetryStatus, applyTelemetry, blockFor, linesFor, VARS, START } = require('../../plugin/lib/telemetry.js');

const status = (opts) => telemetryStatus({ exists: () => true, home: '/home/dev', platform: 'linux', env: {}, ...opts });

test('both variables are named with a reason', () => {
  assert.deepEqual(VARS.map((v) => `${v.name}=${v.value}`), ['OPENSPEC_TELEMETRY=0', 'DO_NOT_TRACK=1']);
  for (const v of VARS) assert.ok(v.why.length > 10, v.name);
});

test('a human who already set the variables is not asked', () => {
  assert.equal(status({ env: { OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1' } }).ready, true);
  // One alone is not enough, and an empty value is not a choice.
  assert.equal(status({ env: { DO_NOT_TRACK: '1' } }).ready, false);
  assert.equal(status({ env: { OPENSPEC_TELEMETRY: '', DO_NOT_TRACK: '' } }).ready, false);
  assert.deepEqual(status({ env: { DO_NOT_TRACK: '0' } }).set, { OPENSPEC_TELEMETRY: null, DO_NOT_TRACK: '0' });
});

test('the startup files of the shell are offered, the login shell first', () => {
  const t = status({ env: { SHELL: '/bin/zsh' }, exists: (f) => f.endsWith('.zshrc') });
  assert.deepEqual(t.targets.map((x) => x.shell), ['zsh', 'bash', 'bash', 'sh', 'fish']);
  const zsh = t.targets.find((x) => x.shell === 'zsh');
  assert.equal(zsh.isLoginShell, true);
  assert.equal(zsh.exists, true);
  assert.equal(t.targets.find((x) => x.shell === 'bash').exists, false);
  assert.deepEqual(zsh.lines, ['export OPENSPEC_TELEMETRY=0', 'export DO_NOT_TRACK=1']);
});

test('fish gets fish syntax, not export', () => {
  assert.deepEqual(linesFor('fish'), ['set -gx OPENSPEC_TELEMETRY 0', 'set -gx DO_NOT_TRACK 1']);
});

test('Windows offers the user environment through setx', () => {
  const t = status({ platform: 'win32' });
  assert.equal(t.targets.length, 1);
  assert.equal(t.targets[0].kind, 'windows-user-env');
  assert.deepEqual(t.targets[0].lines, ['setx OPENSPEC_TELEMETRY 0', 'setx DO_NOT_TRACK 1']);
});

test('the block is marked, and goes in only once', () => {
  const block = blockFor('zshrc', 'export FOO=bar\n');
  assert.match(block, /# bobbin: telemetry opt-out[\s\S]*# end bobbin/);
  assert.match(block, /export DO_NOT_TRACK=1/);
  assert.equal(blockFor('zshrc', `x\n${START}\nexport DO_NOT_TRACK=1\n# end bobbin\n`), null);
  // A file with no newline at its end does not get the block glued to the last line.
  assert.match(blockFor('zshrc', 'export FOO=bar'), /^\n\n#/);
});

test('an unknown target is refused', () => {
  const r = applyTelemetry('/etc/passwd', { platform: 'linux', home: '/home/dev', env: {}, exists: () => true });
  assert.equal(r.ok, false);
  assert.match(r.error, /not one of the places/);
});

test('the block is appended to the chosen file, once', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-home-'));
  try {
    const file = path.posix.join(dir.replace(/\\/g, '/'), '.zshrc');
    fs.writeFileSync(file, 'export FOO=bar\n');
    const deps = {
      platform: 'linux', env: { SHELL: '/bin/zsh' }, home: dir.replace(/\\/g, '/'),
      exists: (f) => fs.existsSync(f),
      read: (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null),
      write: (f, text) => fs.appendFileSync(f, text),
    };
    const r = applyTelemetry('zshrc', deps);
    assert.equal(r.ok, true);
    assert.equal(r.written, true);
    const after = fs.readFileSync(file, 'utf8');
    assert.match(after, /export FOO=bar\n\n# bobbin: telemetry opt-out\nexport OPENSPEC_TELEMETRY=0\nexport DO_NOT_TRACK=1\n# end bobbin\n/);

    // Asked twice, the file does not grow.
    const again = applyTelemetry('zshrc', deps);
    assert.equal(again.ok, true);
    assert.equal(again.written, false);
    assert.equal(fs.readFileSync(file, 'utf8'), after);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('setx is run once per variable, and a failure is reported', () => {
  const calls = [];
  const ok = applyTelemetry('windows-user-env', {
    platform: 'win32', env: {}, run: (argv) => { calls.push(argv); return { ok: true, stdout: '', stderr: '' }; },
  });
  assert.equal(ok.ok, true);
  assert.deepEqual(calls, [['setx', 'OPENSPEC_TELEMETRY', '0'], ['setx', 'DO_NOT_TRACK', '1']]);

  const bad = applyTelemetry('windows-user-env', {
    platform: 'win32', env: {}, run: () => ({ ok: false, stdout: '', stderr: 'access denied' }),
  });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /access denied/);
});

test('the setup check reports the telemetry state', () => {
  const { checkSetup } = require('../../plugin/lib/setup.js');
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-repo-'));
  try {
    const r = checkSetup(repo, { env: { OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1' }, home: repo, run: () => ({ ok: false }) });
    assert.equal(r.telemetry.ready, true);
    assert.ok(Array.isArray(r.telemetry.targets));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('the login shell is offered even when its file does not exist yet', () => {
  // A fresh macOS account has no ~/.zshrc, so "only files that exist" would offer nothing.
  const t = telemetryStatus({ env: { SHELL: '/bin/zsh' }, home: '/home/dev', platform: 'linux', exists: () => false });
  const zsh = t.targets.find((x) => x.id === 'zshrc');
  assert.equal(zsh.exists, false);
  assert.equal(zsh.offer, true);
  assert.deepEqual(t.targets.filter((x) => x.offer).map((x) => x.id), ['zshrc']);
});

test('a variable the human set is never overridden', () => {
  // They opted in to OpenSpec but never chose about DO_NOT_TRACK: only the second line goes in.
  const env = { OPENSPEC_TELEMETRY: '1', SHELL: '/bin/zsh' };
  const t = telemetryStatus({ env, home: '/home/dev', platform: 'linux', exists: () => true });
  assert.deepEqual(t.missing, ['DO_NOT_TRACK']);
  assert.deepEqual(t.targets.find((x) => x.id === 'zshrc').lines, ['export DO_NOT_TRACK=1']);

  let written = null;
  const r = applyTelemetry('zshrc', {
    env, platform: 'linux', home: '/home/dev', exists: () => true,
    read: () => 'export OPENSPEC_TELEMETRY=1\n',
    write: (f, text) => { written = text; },
  });
  assert.equal(r.ok, true);
  assert.match(written, /export DO_NOT_TRACK=1/);
  assert.doesNotMatch(written, /OPENSPEC_TELEMETRY/);
});

test('nothing is written when both variables are already set', () => {
  const env = { OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1' };
  const r = applyTelemetry('windows-user-env', { env, platform: 'win32', run: () => { throw new Error('must not run'); } });
  assert.equal(r.ok, true);
  assert.equal(r.written, false);
});
