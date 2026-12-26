'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {marker, countMarkers} = require('../../plugin/lib/gate-marker.js');

test('@gate-block-marker counts a marker inside escaped JSON text', () => {
  const reason = `verify-gate (failed check 1 of 3):\n${marker('a279', 1)}\nstory step "test" failed`;
  const escaped = JSON.stringify({success: false, message: JSON.stringify({reason})});
  const record = {type: 'user', message: {content: [{type: 'tool_result', content: escaped}]}};
  assert.equal(countMarkers([record], 'a279'), 1);
});

test('@gate-block-marker counts the same failure once', () => {
  const first = {text: marker('a279', 1)};
  assert.equal(countMarkers([first, {copy: first.text}, {text: marker('a279', 2)}], 'a279'), 2);
});

test('@gate-block-marker ignores the marker of another agent', () => {
  const records = [{text: marker('b111', 1)}, {text: marker('a2790', 2)}, {text: marker('a279.x', 3)}];
  assert.equal(countMarkers(records, 'a279'), 0);
  assert.equal(countMarkers([...records, {text: marker('a279', 1)}], 'a279'), 1);
});
