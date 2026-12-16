'use strict';
// findPlugin reads `claude plugin list --json`. The fixture is real output from Claude Code
// 2.1.329 (paths scrubbed); refresh it when Claude Code changes the format.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { findPlugin, hasMarketplace } = require('../../install/install.js');

const fixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'plugin-list.json'), 'utf8');

test('finds an installed plugin by id with its enabled flag', () => {
  const p = findPlugin(fixture, 'memsearch@memsearch-plugins');
  assert.equal(p.enabled, true);
  assert.equal(p.version, '0.4.21');
});

test('a plugin that is not listed is not found', () => {
  assert.equal(findPlugin(fixture, 'bobbin@bobbin'), null);
});

test('the fixture with bobbin added and disabled is read as disabled', () => {
  const list = JSON.parse(fixture);
  list.push({ id: 'bobbin@bobbin', version: '0.1.0', scope: 'user', enabled: false });
  assert.equal(findPlugin(JSON.stringify(list), 'bobbin@bobbin').enabled, false);
});

test('non-JSON output is treated as not found', () => {
  assert.equal(findPlugin('Installed plugins:\n  > bobbin@bobbin', 'bobbin@bobbin'), null);
  assert.equal(hasMarketplace('', 'bobbin'), false);
  assert.equal(hasMarketplace('[{"name":"bobbin","source":"directory"}]', 'bobbin'), true);
});
