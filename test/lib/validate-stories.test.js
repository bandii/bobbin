'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { parseConfig } = require('../../plugin/lib/config.js');
const { parseStories } = require('../../plugin/lib/stories.js');
const { validateConfig, checkConfig } = require('../../plugin/lib/validate-config.js');
const { validateStories, checkChange } = require('../../plugin/lib/validate-stories.js');

const ROOT = path.join(__dirname, '..', '..');
const FIXTURES = path.join(__dirname, '..', 'fixtures');
const read = (...p) => fs.readFileSync(path.join(FIXTURES, ...p), 'utf8');
const exampleComponents = validateConfig(parseConfig(read('config', 'bobbin.yaml')).data, { trackedFiles: null, fileExists: () => true }).config.components;
const codes = (r) => r.errors.map((e) => e.code);
const check = (md, change = 'c', components = exampleComponents) => validateStories(parseStories(change, md), { components });

// --- 3.1 structure ---------------------------------------------------------------------------

test('the two-story fixture passes against the example config', () => {
  const r = validateStories(parseStories('add-csv-export', read('stories', 'two-stories.md')), { components: exampleComponents });
  assert.deepEqual(r.errors, []);
  assert.equal(r.ok, true);
});

test('the single-story fixture fails only on its stray checkbox', () => {
  const r = validateStories(parseStories('fix-login', read('stories', 'single-story.md')), { components: exampleComponents });
  assert.deepEqual(codes(r), ['checkbox-outside-group']);
  assert.match(r.errors[0].message, /line 1/);
});

test('missing paths names the group', () => {
  const r = check('## 1. Parser\nStory: parser\n\n- [ ] 1.1 t\n');
  assert.deepEqual(codes(r), ['missing-paths']);
  assert.match(r.errors[0].message, /"## 1\. Parser" \(line 1\)/);
});

test('an empty Paths line counts as missing', () => {
  assert.deepEqual(codes(check('## 1. A\nPaths:\n- [ ] 1.1 t\n')), ['missing-paths']);
});

test('missing story key in a multi-story change names that group', () => {
  const r = check('## 1. A\nStory: a\nPaths: src/Core/**\n- [ ] t\n\n## 2. B\nPaths: web/**\n- [ ] t\n');
  assert.deepEqual(codes(r), ['missing-story']);
  assert.match(r.errors[0].message, /"## 2\. B"/);
});

test('a single group may leave out Story', () => {
  assert.deepEqual(codes(check('## 1. Fix\nPaths: src/Api/**\n- [ ] t\n')), []);
});

test('bad and duplicate keys', () => {
  const r = check('## 1. A\nStory: Parser_1\nPaths: web/**\n- [ ] t\n## 2. B\nStory: b\nPaths: web/**\n- [ ] t\n## 3. C\nStory: b\nPaths: web/**\n- [ ] t\n');
  assert.deepEqual(codes(r), ['bad-key', 'duplicate-key']);
  assert.match(r.errors[1].message, /"## 3\. C".*"b".*"## 2\. B"/);
});

test('@gate-and-tier-rules.story-keys fix-<n> keys are reserved for fix stories', () => {
  const md = (key) => `## 1. A\nStory: ${key}\nPaths: src/Core/**\n- [ ] t\n\n## 2. B\nStory: other\nPaths: src/Api/**\n- [ ] t\n`;
  const r = check(md('fix-1'));
  assert.deepEqual(codes(r), ['reserved-key']);
  assert.match(r.errors[0].message, /"fix-1" is reserved for the conductor's fix stories/);
  assert.deepEqual(codes(check(md('fix-12'))), ['reserved-key']);
  assert.deepEqual(codes(check(md('fix-login'))), []);
  assert.deepEqual(codes(check(md('fixes'))), []);
});

test('@gate-and-tier-rules.story-keys a single-story change named fix-1 stays valid', () => {
  const r = validateStories(parseStories('fix-1', '## 1. Fix\nPaths: src/Core/**\n- [ ] t\n'), { components: exampleComponents });
  assert.deepEqual(r.errors, []);
});

test('unknown Depends key fails', () => {
  const r = check('## 1. A\nStory: a\nPaths: web/**\nDepends: model\n- [ ] t\n## 2. B\nStory: b\nPaths: web/**\n- [ ] t\n');
  assert.deepEqual(codes(r), ['unknown-depends']);
  assert.match(r.errors[0].message, /"model"/);
});

test('a dependency cycle is listed', () => {
  const r = check('## 1. A\nStory: a\nPaths: web/**\nDepends: b\n- [ ] t\n## 2. B\nStory: b\nPaths: web/**\nDepends: a\n- [ ] t\n');
  assert.deepEqual(codes(r), ['story-cycle']);
  assert.match(r.errors[0].message, /a -> b -> a/);
});

test('a checkbox outside any group fails', () => {
  assert.deepEqual(codes(check('- [ ] 0.1 loose\n## 1. A\nPaths: web/**\n- [ ] t\n')), ['checkbox-outside-group']);
});

test('no groups at all fails', () => {
  assert.deepEqual(codes(check('# Tasks\n\nNothing yet.\n')), ['no-stories']);
});

// --- 3.2 paths -------------------------------------------------------------------------------

test('a glob inside a broader component glob passes', () => {
  const components = { app: { paths: ['src/**'] } };
  assert.deepEqual(codes(check('## 1. A\nPaths: src/Upload/**, src/Upload/parser.js\n- [ ] t\n', 'c', components)), []);
});

test('a path outside every component names the story and the path', () => {
  const r = check('## 1. Gen\nStory: gen\nPaths: tools/gen/**\n- [ ] t\n', 'add-gen');
  assert.deepEqual(codes(r), ['path-outside-components']);
  assert.match(r.errors[0].message, /add-gen\.gen.*"tools\/gen\/\*\*"/);
});

test('story paths must be relative and use /', () => {
  const r = check('## 1. A\nPaths: src\\Api\\**, /etc/**, ../x/**\n- [ ] t\n');
  assert.deepEqual(codes(r), ['bad-story-path', 'bad-story-path', 'bad-story-path']);
});

test('components null skips only the path check', () => {
  assert.deepEqual(codes(check('## 1. A\nPaths: tools/**\n- [ ] t\n', 'c', null)), []);
});

// --- 3.3 checkChange -------------------------------------------------------------------------

function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
}

function tempRepo(files) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-stories-'));
  git(repo, 'init', '-q');
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
    fs.writeFileSync(path.join(repo, rel), text);
  }
  git(repo, 'add', '-A');
  return repo;
}

const CONFIG = 'components:\n  app:\n    paths: ["src/**"]\n    tests: none\n  repo:\n    paths: ["*", "openspec/**"]\n    tests: none\n';
const VALID = '## 1. A\nStory: a\nPaths: src/a/**\n- [ ] 1.1 t\n\n## 2. B\nStory: b\nPaths: src/b/**\nDepends: a\n- [ ] 2.1 t\n';

test('checkChange: a missing change', (t) => {
  const repo = tempRepo({ 'bobbin.yaml': CONFIG });
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  assert.deepEqual(codes(checkChange(repo, 'nope')), ['change-missing']);
  assert.deepEqual(codes(checkChange(repo, '../x')), ['bad-change-name']);
});

test('checkChange: a broken config is reported instead of story paths', (t) => {
  const repo = tempRepo({ 'bobbin.yaml': 'components: [\n', 'openspec/changes/add-x/tasks.md': VALID });
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const r = checkChange(repo, 'add-x');
  assert.deepEqual(codes(r), ['config-invalid']);
  assert.equal(r.stories, null);
});

test('checkChange: a valid change', (t) => {
  const repo = tempRepo({ 'bobbin.yaml': CONFIG, 'openspec/changes/add-x/tasks.md': VALID });
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const r = checkChange(repo, 'add-x');
  assert.deepEqual(r.errors, []);
  assert.equal(r.ok, true);
  assert.deepEqual(r.stories.map((s) => s.id), ['add-x.a', 'add-x.b']);
});

// --- 3.4 this repository ---------------------------------------------------------------------

test('this repository\'s bobbin.yaml has no errors', () => {
  const r = checkConfig(ROOT);
  assert.deepEqual(r.errors, []);
});

test('this change\'s own tasks.md passes against this repository\'s bobbin.yaml', () => {
  if (!fs.existsSync(path.join(ROOT, 'openspec', 'changes', 'config-and-stories'))) return; // archived later
  const r = checkChange(ROOT, 'config-and-stories');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.stories.map((s) => s.key), ['helpers', 'config-validator', 'story-validator', 'integration']);
});
