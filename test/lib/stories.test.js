'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { parseStories } = require('../../plugin/lib/stories.js');

const FIXTURES = path.join(__dirname, '..', 'fixtures', 'stories');
const read = (name) => fs.readFileSync(path.join(FIXTURES, name), 'utf8');

test('two stories with paths, depends and acceptance', () => {
  const { stories, outside } = parseStories('add-csv-export', read('two-stories.md'));
  assert.equal(outside.length, 0);
  assert.deepEqual(stories.map((s) => s.id), ['add-csv-export.endpoint', 'add-csv-export.button']);
  const [endpoint, button] = stories;
  assert.deepEqual(endpoint.paths, ['src/Api/Export/**', 'test/Api/Export/**']);
  assert.deepEqual(endpoint.depends, []);
  assert.equal(endpoint.number, '1');
  assert.equal(endpoint.title, 'Export endpoint');
  assert.deepEqual(button.depends, ['endpoint']);
  assert.equal(button.acceptance, 'the button downloads the file named orders-<date>.csv');
  assert.deepEqual(endpoint.tasks.map((t) => [t.number, t.done]), [['1.1', false], ['1.2', true]]);
  assert.equal(button.tasks.length, 1);
});

test('single group without Story uses the change name; stray checkbox is outside', () => {
  const { stories, outside } = parseStories('fix-login', read('single-story.md'));
  assert.equal(stories.length, 1);
  assert.equal(stories[0].id, 'fix-login');
  assert.equal(stories[0].key, null);
  assert.deepEqual(stories[0].tasks.map((t) => t.done), [false, true]);
  assert.equal(outside.length, 1);
  assert.equal(outside[0].number, '0.1');
  assert.equal(outside[0].line, 1);
});

test('a group without Story in a multi-group change has no id', () => {
  const md = '## 1. A\nStory: a\nPaths: x/**\n- [ ] 1.1 t\n\n## 2. B\nPaths: y/**\n- [ ] 2.1 t\n';
  const { stories } = parseStories('c', md);
  assert.deepEqual(stories.map((s) => s.id), ['c.a', null]);
});

test('story lines after the first checkbox are not read as story lines', () => {
  const md = '## 1. A\nPaths: x/**\n- [ ] 1.1 t\nStory: late\n';
  const { stories } = parseStories('c', md);
  assert.equal(stories[0].key, null);
});

test('this change\'s own tasks.md parses into seven stories', () => {
  const file = path.join(__dirname, '..', '..', 'openspec', 'changes', 'bootstrap-plugin-and-installer', 'tasks.md');
  if (!fs.existsSync(file)) return; // archived later; the check matters while the change is open
  const { stories, outside } = parseStories('bootstrap-plugin-and-installer', fs.readFileSync(file, 'utf8'));
  assert.equal(stories.length, 7);
  assert.equal(outside.length, 0);
  assert.ok(stories.every((s) => s.key && s.paths && s.paths.length));
  assert.deepEqual(stories.find((s) => s.key === 'integration').depends, ['plugin-shell', 'readers', 'installer-core', 'bootstraps']);
});
