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

test('@drop-models-json the four names are in order from weakest to strongest', () => {
  assert.deepEqual(models.ALIASES, ['haiku', 'sonnet', 'opus', 'fable']);
  assert.deepEqual(models.ALIASES.map((a) => models.rank(a)), [0, 1, 2, 3]);
});

test('stronger picks the alias listed later', () => {
  assert.equal(models.stronger('haiku', 'sonnet'), 'sonnet');
  assert.equal(models.stronger('opus', 'sonnet'), 'opus');
  assert.equal(models.stronger('opus', 'opus'), 'opus');
});

test('@add-opencode-support strength follows the alias order, not a full model reference', () => {
  assert.equal(models.stronger('opus', 'fable'), 'fable');
  assert.equal(models.isKnown('anthropic/claude-opus-5-6'), false);
});

test('unknown alias is reported as unknown', () => {
  assert.equal(models.isKnown('gpt-4'), false);
  assert.equal(models.rank('gpt-4'), -1);
  assert.throws(() => models.stronger('gpt-4', 'opus'), /Unknown model alias: gpt-4/);
  assert.equal(models.isKnown('sonnet'), true);
});
