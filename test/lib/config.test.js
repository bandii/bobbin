'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { loadConfig, parseConfig } = require('../../plugin/lib/config.js');

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'config');

test('the design example loads', () => {
  const r = loadConfig(FIXTURE);
  assert.equal(r.status, 'ok');
  assert.deepEqual(Object.keys(r.data.components), ['core', 'api', 'web', 'repo']);
  assert.deepEqual(r.data.components.api.depends_on, ['core']);
  assert.deepEqual(r.data.components.core.story[0].cmd.slice(-1), ['story={id}']);
  assert.equal(r.data.full[0].timeout_minutes, 30);
  assert.equal(r.data.models.worker, 'sonnet');
});

test('a missing file is "missing", not a crash', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-config-'));
  try {
    assert.equal(loadConfig(dir).status, 'missing');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('broken YAML is "invalid" with a line number', () => {
  const r = parseConfig('components:\n  core:\n    paths: ["src/**"\n  api: {}\n');
  assert.equal(r.status, 'invalid');
  assert.equal(typeof r.line, 'number');
  assert.ok(r.line >= 3, `line ${r.line}`);
  assert.ok(r.message.length > 0);
});

test('an empty file is an empty configuration', () => {
  assert.deepEqual(parseConfig(''), { status: 'ok', data: {} });
});
