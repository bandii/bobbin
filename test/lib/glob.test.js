'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { isGlob, matchGlob, samplePath, overlaps } = require('../../plugin/lib/glob.js');

test('* matches root files only', () => {
  assert.ok(matchGlob('*', 'README.md'));
  assert.ok(matchGlob('*', '.gitignore'));
  assert.ok(!matchGlob('*', 'docs/design.md'));
});

test('docs/** matches everything below docs at any depth', () => {
  assert.ok(matchGlob('docs/**', 'docs/design.md'));
  assert.ok(matchGlob('docs/**', 'docs/ideas/guided-start.md'));
  assert.ok(!matchGlob('docs/**', 'documents/a.md'));
  assert.ok(!matchGlob('docs/**', 'src/docs/a.md'));
});

test('**/*.test.ts matches at several depths', () => {
  assert.ok(matchGlob('**/*.test.ts', 'a.test.ts'));
  assert.ok(matchGlob('**/*.test.ts', 'web/a.test.ts'));
  assert.ok(matchGlob('**/*.test.ts', 'web/src/orders/a.test.ts'));
  assert.ok(!matchGlob('**/*.test.ts', 'web/a.test.js'));
  assert.ok(matchGlob('web/**/*.test.ts', 'web/a.test.ts'));
  assert.ok(matchGlob('web/**/*.test.ts', 'web/x/y/a.test.ts'));
});

test('? stays within a segment; literal paths and dots are literal', () => {
  assert.ok(matchGlob('a?c', 'abc'));
  assert.ok(!matchGlob('a?c', 'a/c'));
  assert.ok(matchGlob('plugin/lib/glob.js', 'plugin/lib/glob.js'));
  assert.ok(!matchGlob('plugin/lib/glob.js', 'plugin/lib/globxjs'));
  assert.ok(!matchGlob('plugin/lib/glob.js', 'plugin/lib/glob.js.bak'));
});

test('braces and character classes are rejected', () => {
  assert.throws(() => matchGlob('src/{a,b}/**', 'src/a/x'), /Unsupported pattern/);
  assert.throws(() => matchGlob('src/[ab]/**', 'src/a/x'), /Unsupported pattern/);
});

test('isGlob and samplePath', () => {
  assert.ok(isGlob('src/**'));
  assert.ok(!isGlob('README.md'));
  assert.equal(samplePath('src/Upload/**'), 'src/Upload/x');
  assert.equal(samplePath('**/*.test.ts'), 'x/x.test.ts');
  assert.equal(samplePath('*'), 'x');
  assert.ok(matchGlob('src/**', samplePath('src/Upload/**')));
});

test('@epic-execution.overlap nested globs overlap', () => {
  assert.ok(overlaps('src/Upload/**', 'src/Upload/Parser.cs'));
  assert.ok(overlaps('src/Upload/Parser.cs', 'src/Upload/**'));
});

test('@epic-execution.overlap separate folders do not overlap', () => {
  assert.ok(!overlaps('src/Upload/**', 'src/Api/**'));
});

test('@epic-execution.overlap equal literal paths overlap', () => {
  assert.ok(overlaps('src/a.js', 'src/a.js'));
  assert.ok(!overlaps('src/a.js', 'src/b.js'));
});

test('@epic-execution.overlap * does not overlap docs/**', () => {
  assert.ok(!overlaps('*', 'docs/**'));
  assert.ok(!overlaps('docs/**', '*'));
});

test('@epic-execution.overlap plugin/** overlaps plugin/lib/*.js', () => {
  assert.ok(overlaps('plugin/**', 'plugin/lib/*.js'));
  assert.ok(overlaps('plugin/lib/*.js', 'plugin/**'));
});
