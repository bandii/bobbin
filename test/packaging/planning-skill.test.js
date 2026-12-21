'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const text = fs.readFileSync(
  path.join(__dirname, '..', '..', 'plugin', 'skills', 'planning', 'SKILL.md'),
  'utf8'
);

test('@worker-skills.planning skill text mentions skills.planning', () => {
  assert.match(text, /skills\.planning/);
});

test('@worker-skills.planning skill says to call no other skills', () => {
  assert.match(text, /those skills and no other skills/);
});

test('@worker-skills.planning a skill does not lift the rules, naming tasks.md and commit', () => {
  assert.match(text, /does not lift the rules/);
  assert.match(text, /only `tasks\.md`/);
  assert.match(text, /never commit/);
});

test('@worker-skills.planning empty list means no skills', () => {
  assert.match(text, /no list \(or an empty one\), call no skills/);
});
