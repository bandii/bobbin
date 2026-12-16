'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const models = require('../../plugin/lib/models.js');

const PLUGIN = path.join(__dirname, '..', '..', 'plugin');

test('tested-versions.json has one version per key', () => {
  const v = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'tested-versions.json'), 'utf8'));
  assert.match(v.openspec, /^\d+\.\d+\.\d+$/);
  assert.match(v.node, /^\d+\.\d+\.\d+$/);
});

test('models.json lists aliases with all prices and a date', () => {
  const data = models.loadModels();
  assert.match(data.prices_date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(data.models.length >= 3);
  for (const m of data.models) {
    for (const key of ['input', 'output', 'cache_write_5m', 'cache_write_1h', 'cache_read']) {
      assert.equal(typeof m.prices[key], 'number', `${m.alias}.${key}`);
    }
  }
  assert.deepEqual(models.aliases().slice(0, 3), ['haiku', 'sonnet', 'opus']);
});

test('stronger picks the alias listed later', () => {
  assert.equal(models.stronger('haiku', 'sonnet'), 'sonnet');
  assert.equal(models.stronger('opus', 'sonnet'), 'opus');
  assert.equal(models.stronger('opus', 'opus'), 'opus');
});

test('unknown alias is reported as unknown', () => {
  assert.equal(models.isKnown('gpt-4'), false);
  assert.equal(models.rank('gpt-4'), -1);
  assert.throws(() => models.stronger('gpt-4', 'opus'), /Unknown model alias: gpt-4/);
  assert.equal(models.isKnown('sonnet'), true);
});
