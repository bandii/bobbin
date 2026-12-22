'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const {noteText} = require('../../plugin/lib/notes.js');

test('@agent-notes.config text comes back trimmed', () => {
    assert.equal(noteText('  Use the skill my-plugin:debug.\n', '/r'), 'Use the skill my-plugin:debug.');
});

test('@agent-notes.config a pointer gives a read line with the joined path', () => {
    const root = path.join('/work', 'tree');
    assert.equal(noteText({file: 'docs/n.md'}, root), `Read \`${path.join(root, 'docs/n.md')}\` for these notes.`);
});

test('@agent-notes.config nothing gives null', () => {
    for (const v of [undefined, null, '']) assert.equal(noteText(v, '/r'), null);
});
