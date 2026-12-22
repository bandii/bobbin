'use strict';
// The design page describes the component fixer and what counts as friction.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const DESIGN = fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'design.md'), 'utf8');

test('@component-fixer the design page describes the component fixer and friction', () => {
  assert.match(DESIGN, /component can set its own `fixer`/);
  assert.match(DESIGN, /top-level `fixer` must then be set/);
  assert.match(DESIGN, /same model[\s\S]{0,40}warning/);
  assert.match(DESIGN, /component fixer gets one attempt/);
  assert.match(DESIGN, /top-level `fixer` follows/);
  assert.match(DESIGN, /worker fixes itself[\s\S]{0,60}not friction/);
});
