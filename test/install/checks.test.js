'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { main, compareVersions, parseVersion } = require('../../install/install.js');
const { fakeEnv } = require('./fake-env.js');

test('version helpers', () => {
  assert.equal(parseVersion('git version 2.45.1.windows.1'), '2.45.1');
  assert.equal(parseVersion('v22.20'), '22.20.0');
  assert.equal(parseVersion('nothing'), null);
  assert.equal(compareVersions('22.19.9', '22.20.0'), -1);
  assert.equal(compareVersions('24.0.0', '22.20.0'), 1);
  assert.equal(compareVersions('22.20.0', '22.20.0'), 0);
});

test('everything ready: all-ready table and exit 0', async () => {
  const f = fakeEnv();
  assert.equal(await main([], f.env), 0);
  const out = f.output();
  for (const label of ['Git', 'Node.js', 'npm', 'Claude Code CLI', 'OpenSpec CLI', 'OpenSpec skills for Claude Code', 'Bobbin plugin in Claude Code']) {
    assert.match(out, new RegExp(`^${label.replace(/\./g, '\\.')}\\s+ready`, 'm'), label);
  }
  assert.match(out, /All required items are ready\./);
  assert.doesNotMatch(out, /MISSING/);
  assert.deepEqual(f.installCalls(), []);
  assert.deepEqual(f.prompts, []);
});

test('Node.js below the tested minimum is too old with both versions', async () => {
  const f = fakeEnv({ node: '20.11.1' });
  assert.equal(await main(['--check'], f.env), 1);
  assert.match(f.output(), /^Node\.js\s+TOO OLD, found 20\.11\.1, tested >= 22\.20\.0/m);
  assert.match(f.output(), /x Node\.js: TOO OLD[\s\S]*fix: run the Bobbin install script again/);
});

test('Windows labels Git as Git for Windows', async () => {
  const f = fakeEnv({ platform: 'win32' });
  assert.equal(await main(['--check'], f.env), 0);
  assert.match(f.output(), /^Git for Windows\s+ready/m);
});

test('unknown option is rejected', async () => {
  const f = fakeEnv();
  assert.equal(await main(['--bogus'], f.env), 2);
});
