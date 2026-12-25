'use strict';
// The OpenCode model parser and config reader, run from a staged package.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {execFileSync} = require('child_process');
const {stage} = require('./helpers/stage.js');

let dir;
let parseReference;
let parseOpencode;
let checkConfig;
test.before(() => {
  dir = stage();
  ({parseReference, parseOpencode} = require(path.join(dir, 'lib', 'opencode-models.js')));
  ({checkConfig} = require(path.join(dir, 'lib', 'config.js')));
});
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));

const codes = (r) => r.errors.map((e) => e.code);

test('@add-opencode-support @opencode-model-overrides a full reference splits into provider, model and variant', () => {
  assert.deepEqual(parseReference('openai/gpt-6.1-sol#high'), {
    ref: 'openai/gpt-6.1-sol#high', provider: 'openai', model: 'gpt-6.1-sol', variant: 'high',
  });
  assert.equal(parseReference('openai/gpt-6.1-sol').variant, null);
});

test('@add-opencode-support @opencode-model-overrides the split is at the first "/" and the last "#"', () => {
  const r = parseReference('openrouter/anthropic/claude#x#low');
  assert.equal(r.provider, 'openrouter');
  assert.equal(r.model, 'anthropic/claude#x');
  assert.equal(r.variant, 'low');
});

test('@add-opencode-support @opencode-model-overrides malformed references are rejected', () => {
  const bad = ['', 'sonnet', '/model', 'provider/', 'provider/#high', 'provider/model#', 'a b/model',
    'provider/mo del', 'provider/model#hi gh', ' provider/model', 'provider/model\n', 5, null, ['a/b']];
  for (const value of bad) assert.equal(parseReference(value), null, JSON.stringify(value));
});

test('@add-opencode-support @opencode-model-overrides no opencode setting gives an empty map', () => {
  for (const value of [undefined, null, {}, {models: null}, {models: {}}]) {
    assert.deepEqual(parseOpencode(value), {models: {}, errors: []}, JSON.stringify(value));
  }
});

test('@add-opencode-support @opencode-model-overrides a partial map is valid', () => {
  const r = parseOpencode({models: {sonnet: 'anthropic/claude-sonnet-5-5#high'}});
  assert.deepEqual(r.errors, []);
  assert.deepEqual(Object.keys(r.models), ['sonnet']);
  assert.equal(r.models.sonnet.variant, 'high');
});

test('@opencode-model-overrides the roles are keys beside the aliases, with the same parsed shape', () => {
  const keys = ['worker', 'escalator', 'fixer', 'haiku', 'sonnet', 'opus', 'fable'];
  const r = parseOpencode({models: Object.fromEntries(keys.map((k) => [k, `openai/${k}#high`]))});
  assert.deepEqual(r.errors, []);
  assert.deepEqual(Object.keys(r.models), keys);
  for (const k of keys) {
    assert.deepEqual(r.models[k], {ref: `openai/${k}#high`, provider: 'openai', model: k, variant: 'high'});
  }
});

test('@opencode-model-overrides a role with a malformed reference fails', () => {
  const r = parseOpencode({models: {worker: 'sonnet', escalator: 'a/b#', fixer: 'a /b'}});
  assert.deepEqual(codes(r), ['bad-model-ref', 'bad-model-ref', 'bad-model-ref']);
  assert.deepEqual(r.models, {});
});

test('@add-opencode-support @opencode-model-overrides a wrong shape fails', () => {
  for (const value of ['x', ['models'], {models: 'a/b'}, {models: ['a/b']}]) {
    assert.deepEqual(codes(parseOpencode(value)), ['bad-opencode'], JSON.stringify(value));
  }
});

test('@add-opencode-support @opencode-model-overrides an unknown opencode setting is named', () => {
  const r = parseOpencode({model: {}});
  assert.deepEqual(codes(r), ['bad-opencode']);
  assert.match(r.errors[0].message, /opencode\.model:/);
});

test('@add-opencode-support @opencode-model-overrides an unknown alias key is named', () => {
  const r = parseOpencode({models: {'gpt-4': 'openai/gpt-4'}});
  assert.deepEqual(codes(r), ['unknown-model']);
  assert.match(r.errors[0].message, /"gpt-4".*worker, escalator, fixer, haiku, sonnet, opus, fable/);
});

test('@add-opencode-support @opencode-model-overrides every bad entry is reported with the valid form', () => {
  const r = parseOpencode({models: {haiku: 'nope', sonnet: 'a/b#', opus: 'a/b'}});
  assert.deepEqual(codes(r), ['bad-model-ref', 'bad-model-ref']);
  assert.deepEqual(r.errors.map((e) => e.where), ['opencode.models.haiku', 'opencode.models.sonnet']);
  for (const e of r.errors) assert.match(e.message, /provider\/model#variant/);
  assert.deepEqual(Object.keys(r.models), ['opus']);
});

// --- the config reader -------------------------------------------------------------------------

const APP = `
components:
  app:
    paths: ["**"]
    tests: none
`;

function repository(t, text) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-config-'));
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  if (text !== null) fs.writeFileSync(path.join(repo, 'bobbin.yaml'), text);
  return repo;
}

// A package whose shared validator finds nothing in the OpenCode block, as one that does not parse it.
function silentStage(t) {
  const other = stage();
  t.after(() => fs.rmSync(other, {recursive: true, force: true}));
  fs.writeFileSync(path.join(other, 'generated', 'lib', 'opencode-models.js'),
    'module.exports = {parseOpencode: () => ({models: {}, errors: []})};\n');
  return require(path.join(other, 'lib', 'config.js'));
}

test('@opencode-model-overrides the reader accepts role references and returns them parsed', (t) => {
  const repo = repository(t, `${APP}opencode:\n  models:\n    worker: acme/medium#high\n    sonnet: acme/small\n`);
  for (const reader of [checkConfig, silentStage(t).checkConfig]) {
    const r = reader(repo);
    assert.deepEqual(r.errors, []);
    assert.equal(r.ok, true);
    assert.deepEqual(Object.keys(r.config.opencode.models), ['worker', 'sonnet']);
    assert.equal(r.config.opencode.models.worker.variant, 'high');
    assert.equal(r.config.models.worker, 'sonnet');
  }
});

test('@opencode-model-overrides the reader reports each OpenCode error once, beside the shared errors', (t) => {
  const repo = repository(t, `
components:
  app:
    paths: ["**"]
    tests: none
    opencode: {}
models: { worker: nope }
opencode:
  extra: 1
  models:
    sonnet: bad
    gpt-4: openai/gpt-4
`);
  for (const reader of [checkConfig, silentStage(t).checkConfig]) {
    const r = reader(repo);
    assert.equal(r.ok, false);
    assert.deepEqual(r.errors.map((e) => e.where), [
      'models.worker', 'opencode.extra', 'opencode.models.sonnet', 'opencode.models.gpt-4',
      'components.app.opencode',
    ]);
  }
});

test('@opencode-model-overrides the reader leaves a missing or broken bobbin.yaml to the shared checks', (t) => {
  assert.deepEqual(codes(checkConfig(repository(t, null))), ['config-missing']);
  assert.deepEqual(codes(checkConfig(repository(t, 'a: [\n'))), ['config-invalid']);
  assert.deepEqual(codes(checkConfig(repository(t, '- a\n'))), ['not-a-map']);
});

test('@opencode-model-overrides setup reports the config as the OpenCode reader sees it', async (t) => {
  const repo = repository(t, `${APP}opencode:\n  models:\n    worker: acme/medium\n`);
  execFileSync('git', ['init', '-q'], {cwd: repo});
  const {setupCheck} = require(path.join(dir, 'lib', 'setup.js'));
  const list = {list: async () => ({data: []})};
  const ctx = {location: {directory: repo}, model: list, skill: list, mcp: list};
  const hooks = {registered: new Set(), failures: new Map()};
  const result = await setupCheck(ctx, hooks, {home: repo, env: {}, run: () => ({ok: false, stdout: ''})});
  assert.equal(result.config.exists, true);
  assert.equal(result.config.ok, true);
  assert.deepEqual(result.config.errors, []);
});
