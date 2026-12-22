'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const text = fs.readFileSync(
  path.join(__dirname, '..', '..', 'plugin', 'skills', 'planning', 'SKILL.md'),
  'utf8'
);

test('@worker-skills skill text mentions skills.planning', () => {
  assert.match(text, /skills\.planning/);
});

test('@worker-skills skill says to call no other skills', () => {
  assert.match(text, /those skills and no other skills/);
});

test('@worker-skills a skill does not lift the rules, naming tasks.md and commit', () => {
  assert.match(text, /does not lift the rules/);
  assert.match(text, /only `tasks\.md`/);
  assert.match(text, /never commit/);
});

test('@agent-notes step 4 names all three forms of the overall notes', () => {
  const step4 = text.slice(text.indexOf('4. **Read.**'), text.indexOf('5. **Rewrite'));
  assert.match(step4, /`notes` as plain text/);
  assert.match(step4, /`notes: \{ file: <path> \}`, where you read that file/);
  assert.match(step4, /map of roles, `notes\.overall`, which is itself text or `\{ file: <path> \}`/);
});

test('@agent-notes the worker and conductor notes are not followed', () => {
  assert.match(text, /Do not follow `notes\.worker` and `notes\.conductor`/);
});

test('@agent-notes without a list only the skills the overall notes name are allowed', () => {
  assert.match(text, /With no list, you may call only the skills that the overall notes name, and no others/);
});

test('@agent-notes an empty list means no skills', () => {
  assert.match(text, /With an empty list, call no skills/);
});

test('@lessons-learned step 4 reads openspec/lessons.md and lessons do not lift the rules', () => {
  const step4 = text.slice(text.indexOf('4. **Read.**'), text.indexOf('5. **Rewrite'));
  assert.match(step4, /`openspec\/lessons\.md`/);
  assert.match(text, /Lessons in `openspec\/lessons\.md` are advice\. They do not lift the rules/);
});

test('@agent-notes a note does not lift the rules', () => {
  assert.match(text, /a note does not lift the rules/);
});

test('@no-follow-up-section step 5 repairs a not-a-story group', () => {
  const step5 = text.slice(text.indexOf('5. **Rewrite'), text.indexOf('6. **New component.**'));
  assert.match(step5, /`not-a-story`, move its lines unchanged above the first `##` group and remove its heading/);
  assert.match(step5, /Never make a story of it/);
  assert.match(step5, /can move to `design\.md`/);
});
