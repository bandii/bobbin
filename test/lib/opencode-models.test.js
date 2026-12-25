'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {parseReference, parseOpencode} = require('../../plugin/lib/opencode-models.js');

const codes = (r) => r.errors.map((e) => e.code);

test('@add-opencode-support a full reference splits into provider, model and variant', () => {
  assert.deepEqual(parseReference('openai/gpt-6.1-sol#high'), {
    ref: 'openai/gpt-6.1-sol#high', provider: 'openai', model: 'gpt-6.1-sol', variant: 'high',
  });
  assert.equal(parseReference('openai/gpt-6.1-sol').variant, null);
});

test('@add-opencode-support the split is at the first "/" and the last "#"', () => {
  const r = parseReference('openrouter/anthropic/claude#x#low');
  assert.equal(r.provider, 'openrouter');
  assert.equal(r.model, 'anthropic/claude#x');
  assert.equal(r.variant, 'low');
});

test('@add-opencode-support malformed references are rejected', () => {
  const bad = ['', 'sonnet', '/model', 'provider/', 'provider/#high', 'provider/model#', 'a b/model',
    'provider/mo del', 'provider/model#hi gh', ' provider/model', 'provider/model\n', 5, null, ['a/b']];
  for (const value of bad) assert.equal(parseReference(value), null, JSON.stringify(value));
});

test('@add-opencode-support no opencode setting gives an empty map', () => {
  for (const value of [undefined, null, {}, {models: null}, {models: {}}]) {
    assert.deepEqual(parseOpencode(value), {models: {}, errors: []}, JSON.stringify(value));
  }
});

test('@add-opencode-support a partial map is valid', () => {
  const r = parseOpencode({models: {sonnet: 'anthropic/claude-sonnet-5-5#high'}});
  assert.deepEqual(r.errors, []);
  assert.deepEqual(Object.keys(r.models), ['sonnet']);
  assert.equal(r.models.sonnet.variant, 'high');
});

test('@add-opencode-support a wrong shape fails', () => {
  for (const value of ['x', ['models'], {models: 'a/b'}, {models: ['a/b']}]) {
    assert.deepEqual(codes(parseOpencode(value)), ['bad-opencode'], JSON.stringify(value));
  }
});

test('@add-opencode-support an unknown opencode setting is named', () => {
  const r = parseOpencode({model: {}});
  assert.deepEqual(codes(r), ['bad-opencode']);
  assert.match(r.errors[0].message, /opencode\.model:/);
});

test('@add-opencode-support an unknown alias key is named', () => {
  const r = parseOpencode({models: {'gpt-4': 'openai/gpt-4'}});
  assert.deepEqual(codes(r), ['unknown-model']);
  assert.match(r.errors[0].message, /"gpt-4".*haiku, sonnet, opus, fable/);
});

test('@add-opencode-support every bad entry is reported with the valid form', () => {
  const r = parseOpencode({models: {haiku: 'nope', sonnet: 'a/b#', opus: 'a/b'}});
  assert.deepEqual(codes(r), ['bad-model-ref', 'bad-model-ref']);
  assert.deepEqual(r.errors.map((e) => e.where), ['opencode.models.haiku', 'opencode.models.sonnet']);
  for (const e of r.errors) assert.match(e.message, /provider\/model#variant/);
  assert.deepEqual(Object.keys(r.models), ['opus']);
});
