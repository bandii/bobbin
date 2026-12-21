'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { isBobbinSkill, isAllowed, permissionRules } = require('../../plugin/lib/skills.js');

test('@worker-skills.config isAllowed accepts a listed name', () => {
  assert.equal(isAllowed(['db-migration'], 'db-migration'), true);
});

test('@worker-skills.config isAllowed rejects a name that is not listed', () => {
  assert.equal(isAllowed(['db-migration'], 'ce-commit'), false);
});

test('@worker-skills.config isAllowed rejects Bobbin skills even when listed', () => {
  assert.equal(isAllowed(['bobbin:report'], 'bobbin:report'), false);
  assert.equal(isBobbinSkill('bobbin:run'), true);
  assert.equal(isBobbinSkill('db-migration'), false);
});

test('@worker-skills.config isAllowed rejects bad lists and names', () => {
  assert.equal(isAllowed([], 'x'), false);
  assert.equal(isAllowed(null, 'x'), false);
  assert.equal(isAllowed(['x'], undefined), false);
  assert.equal(isAllowed(['x'], ''), false);
});

test('@worker-skills.config permissionRules wraps each name in Skill()', () => {
  assert.deepEqual(permissionRules(['a', 'p:b']), ['Skill(a)', 'Skill(p:b)']);
});
