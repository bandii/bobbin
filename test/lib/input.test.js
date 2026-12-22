'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const path = require('path');
const { parseHookInput, isWorker } = require('../../plugin/lib/input.js');

test('empty input gives an empty object', () => {
  assert.deepEqual(parseHookInput(''), {});
  assert.deepEqual(parseHookInput('  \n'), {});
});

test('unknown fields parse and are kept', () => {
  const input = parseHookInput(JSON.stringify({ hook_event_name: 'Stop', something_new: { a: 1 } }));
  assert.equal(input.hook_event_name, 'Stop');
  assert.deepEqual(input.something_new, { a: 1 });
});

test('cwd is normalized [any-os]', () => {
  const input = parseHookInput(JSON.stringify({ cwd: process.platform === 'win32' ? 'c:\\repo\\x' : '/repo/x/' }));
  assert.equal(input.cwd, process.platform === 'win32' ? 'C:/repo/x' : '/repo/x');
});

test('worker detection uses agent_type', () => {
  assert.ok(isWorker({ agent_id: 'a1', agent_type: 'bobbin:bobbin-worker' }));
  assert.ok(!isWorker({ agent_id: 'a1', agent_type: 'general-purpose' }));
  assert.ok(!isWorker({ session_id: 's' }));
  assert.ok(!isWorker(undefined));
});

test('readHookInput reads stdin in a child process', () => {
  const lib = path.join(__dirname, '..', '..', 'plugin', 'lib', 'input.js').replace(/\\/g, '/');
  const code = `const i=require(${JSON.stringify(lib)}).readHookInput();process.stdout.write(JSON.stringify(i));`;
  const r = spawnSync(process.execPath, ['-e', code], { input: '{"x":1}', encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { x: 1 });
  const empty = spawnSync(process.execPath, ['-e', code], { input: '', encoding: 'utf8' });
  assert.equal(empty.status, 0, empty.stderr);
  assert.deepEqual(JSON.parse(empty.stdout), {});
});
