'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizePath, samePath } = require('../../plugin/lib/paths.js');

const win = { platform: 'win32', tmpdir: 'C:\\Users\\dev\\AppData\\Local\\Temp' };
const posix = { platform: 'linux' };

test('windows: backslash and forward slash forms are equal', () => {
  assert.equal(normalizePath('C:\\Users\\dev\\repo', win), 'C:/Users/dev/repo');
  assert.ok(samePath('C:\\Users\\dev\\repo', 'C:/Users/dev/repo', win));
});

test('windows: git bash drive form', () => {
  assert.equal(normalizePath('/c/Users/dev/repo', win), 'C:/Users/dev/repo');
  assert.equal(normalizePath('/d', win), 'D:/');
  assert.ok(samePath('/c/Users/dev/repo/', 'C:\\Users\\dev\\repo', win));
});

test('windows: /tmp maps to the temp folder', () => {
  assert.equal(normalizePath('/tmp/x/y', win), 'C:/Users/dev/AppData/Local/Temp/x/y');
  assert.equal(normalizePath('/tmp', win), 'C:/Users/dev/AppData/Local/Temp');
});

test('windows: drive letter and case are ignored when comparing', () => {
  assert.equal(normalizePath('c:\\Repo\\a\\..\\b', win), 'C:/Repo/b');
  assert.ok(samePath('c:/repo/B', 'C:\\Repo\\b', win));
});

test('posix: paths keep case and are only cleaned', () => {
  assert.equal(normalizePath('/home/dev/Repo/./a/', posix), '/home/dev/Repo/a');
  assert.equal(normalizePath('/c/stays', posix), '/c/stays');
  assert.equal(normalizePath('/tmp/x', posix), '/tmp/x');
  assert.ok(!samePath('/home/dev/Repo', '/home/dev/repo', posix));
  assert.ok(samePath('/home/dev/repo/', '/home/dev/repo', posix));
});
