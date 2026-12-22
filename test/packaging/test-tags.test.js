// epic_test_tags_retag
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const DIRS = ['test/lib', 'test/packaging', 'test/install'];

// Name of a test(), it() or describe() call that starts with @<change>.<key>.
const OLD_TAG = /(?<![\w'"`.])(?:test|it|describe)(?:\.\w+)?\(\s*(['"`])(@[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*)(?=[\s'"`]|$)/g;

function findStoryIdTags(source) {
  return [...source.matchAll(OLD_TAG)].map((m) => m[2]);
}

function listTestFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listTestFiles(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

test('@epic-test-tags every test name uses the change tag', () => {
  const found = [];
  for (const dir of DIRS) {
    for (const file of listTestFiles(path.join(ROOT, dir))) {
      const tags = findStoryIdTags(fs.readFileSync(file, 'utf8'));
      for (const tag of tags) found.push(`${path.relative(ROOT, file)}: ${tag}`);
    }
  }
  assert.deepStrictEqual(found, []);
});

test('@epic-test-tags the detector flags story-ID tags', () => {
  const name = (s) => `test('${s}', () => {});`;
  assert.deepStrictEqual(findStoryIdTags(name('@epic-test-tags.retag x')), ['@epic-test-tags.retag']);
  assert.deepStrictEqual(findStoryIdTags(name('@epic-test-tags x')), []);
});
