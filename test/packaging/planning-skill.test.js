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

test('@agent-notes.texts step 4 names all three forms of the overall notes', () => {
  const step4 = text.slice(text.indexOf('4. **Read.**'), text.indexOf('5. **Rewrite'));
  assert.match(step4, /`notes` as plain text/);
  assert.match(step4, /`notes: \{ file: <path> \}`, where you read that file/);
  assert.match(step4, /map of roles, `notes\.overall`, which is itself text or `\{ file: <path> \}`/);
});

test('@agent-notes.texts the worker and conductor notes are not followed', () => {
  assert.match(text, /Do not follow `notes\.worker` and `notes\.conductor`/);
});

test('@agent-notes.texts without a list only the skills the overall notes name are allowed', () => {
  assert.match(text, /With no list, you may call only the skills that the overall notes name, and no others/);
});

test('@agent-notes.texts an empty list means no skills', () => {
  assert.match(text, /With an empty list, call no skills/);
});

test('@agent-notes.texts a note does not lift the rules', () => {
  assert.match(text, /a note does not lift the rules/);
});
