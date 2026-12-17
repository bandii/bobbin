'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { findCycle } = require('../../plugin/lib/graph.js');

const edges = (map) => (n) => map[n] || [];

test('no cycle', () => {
  assert.equal(findCycle(['a', 'b', 'c'], edges({ b: ['a'], c: ['a', 'b'] })), null);
});

test('self-loop', () => {
  assert.deepEqual(findCycle(['a'], edges({ a: ['a'] })), ['a', 'a']);
});

test('two-node cycle', () => {
  assert.deepEqual(findCycle(['a', 'b'], edges({ a: ['b'], b: ['a'] })), ['a', 'b', 'a']);
});

test('three-node cycle reached from an acyclic node names only the cycle', () => {
  const map = { start: ['x'], x: ['y'], y: ['z'], z: ['x'] };
  assert.deepEqual(findCycle(['start', 'x', 'y', 'z'], edges(map)), ['x', 'y', 'z', 'x']);
});

test('edges to unknown nodes are skipped', () => {
  assert.equal(findCycle(['a'], edges({ a: ['ghost'] })), null);
});

test('same input gives the same output', () => {
  const map = { a: ['b'], b: ['c'], c: ['a'], d: ['d'] };
  const first = findCycle(['a', 'b', 'c', 'd'], edges(map));
  assert.deepEqual(findCycle(['a', 'b', 'c', 'd'], edges(map)), first);
  assert.deepEqual(first, ['a', 'b', 'c', 'a']);
});
