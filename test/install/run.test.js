'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { quoteForCmd, cmdLine, spawnPlan, resolveOnPath, realRun } = require('../../install/install.js');

test('cmd quoting leaves plain arguments alone and quotes spaces', () => {
  assert.equal(quoteForCmd('@fission-ai/openspec@2.4.1'), '@fission-ai/openspec@2.4.1');
  assert.equal(quoteForCmd('C:\\Program Files\\nodejs\\npm.cmd'), '"C:\\Program Files\\nodejs\\npm.cmd"');
  assert.equal(quoteForCmd('a&b'), '"a&b"');
});

test('cmd quoting refuses what cmd.exe would expand', () => {
  for (const bad of ['%PATH%', 'a!b', 'say "hi"', 'a\nb']) assert.throws(() => quoteForCmd(bad), /Refusing/);
});

test('cmd line wraps the whole command for /s', () => {
  assert.equal(cmdLine('C:\\n\\npm.cmd', ['install', '-g', 'x@1']), '"C:\\n\\npm.cmd install -g x@1"');
});

test('windows shims run through cmd.exe, executables directly [windows]', { skip: process.platform !== 'win32' && 'Windows only' }, () => {
  const files = new Set(['C:\\n\\npm.cmd', 'C:\\g\\git.exe']);
  const opts = {
    platform: 'win32',
    envVars: { PATH: 'C:\\n;C:\\g', PATHEXT: '.COM;.EXE;.BAT;.CMD', ComSpec: 'C:\\Windows\\system32\\cmd.exe' },
    exists: (p) => files.has(p),
  };
  const npm = spawnPlan(['npm', '--version'], opts);
  assert.equal(npm.file, 'C:\\Windows\\system32\\cmd.exe');
  assert.deepEqual(npm.args, ['/d', '/s', '/c', '"C:\\n\\npm.cmd --version"']);
  assert.equal(npm.options.windowsVerbatimArguments, true);
  const git = spawnPlan(['git', '--version'], opts);
  assert.equal(git.file, 'C:\\g\\git.exe');
  assert.deepEqual(git.args, ['--version']);
  assert.ok(spawnPlan(['nope'], opts).missing);
  assert.equal(resolveOnPath('git', opts), 'C:\\g\\git.exe');
});

test('posix runs the command directly', () => {
  assert.deepEqual(spawnPlan(['npm', '--version'], { platform: 'linux' }), { file: 'npm', args: ['--version'], options: {} });
});

test('npm --version runs on this machine [any-os]', () => {
  const r = realRun(['npm', '--version']);
  assert.ok(r.ok, r.stderr);
  assert.match(r.stdout, /^\d+\.\d+\.\d+/);
  assert.ok(realRun(['definitely-not-a-command-bobbin']).notFound);
});
