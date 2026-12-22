'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {git} = require('../../plugin/lib/git.js');
const L = require('../../plugin/lib/lessons.js');

function tempDir() {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lessons-')));
}

const cleanup = (dir) => fs.rmSync(dir, {recursive: true, force: true});

function repoWith(openspecGlob) {
  const dir = tempDir();
  git(['init', '-q'], dir);
  fs.writeFileSync(path.join(dir, 'bobbin.yaml'), JSON.stringify({
    components: {meta: {paths: ['bobbin.yaml', openspecGlob], tests: 'none'}},
  }));
  fs.mkdirSync(path.join(dir, 'openspec', 'changes'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'openspec', 'changes', 'x.md'), 'x\n');
  git(['add', '-A'], dir);
  return dir;
}

test('@lessons-learned a park adds a line with the change and a fixed date', () => {
  const dir = tempDir();
  try {
    const line = L.park(dir, 'demo', 'Tests', 'run `node --test`', {date: '2026-12-22'});
    assert.equal(line, '- [Tests] run `node --test` (demo, 2026-12-22)');
    assert.deepEqual(L.readParked(dir, 'demo'), [line]);
  } finally {
    cleanup(dir);
  }
});

test('@lessons-learned two parks give two lines in order', () => {
  const dir = tempDir();
  try {
    L.park(dir, 'demo', 'Tests', 'first', {date: '2026-12-22'});
    L.park(dir, 'demo', 'Config', 'second', {date: '2026-12-22'});
    assert.deepEqual(L.readParked(dir, 'demo'), [
      '- [Tests] first (demo, 2026-12-22)',
      '- [Config] second (demo, 2026-12-22)',
    ]);
  } finally {
    cleanup(dir);
  }
});

test('@lessons-learned reading a missing file gives an empty list', () => {
  const dir = tempDir();
  try {
    assert.deepEqual(L.readParked(dir, 'demo'), []);
  } finally {
    cleanup(dir);
  }
});

test('@lessons-learned clear removes the file and is safe when it is missing', () => {
  const dir = tempDir();
  try {
    L.clear(dir, 'demo');
    L.park(dir, 'demo', 'Tests', 'x');
    assert.equal(fs.existsSync(L.parkedPath(dir, 'demo')), true);
    L.clear(dir, 'demo');
    assert.equal(fs.existsSync(L.parkedPath(dir, 'demo')), false);
    assert.deepEqual(L.readParked(dir, 'demo'), []);
  } finally {
    cleanup(dir);
  }
});

test('@lessons-learned a park creates .bobbin/.gitignore', () => {
  const dir = tempDir();
  try {
    L.park(dir, 'demo', 'Tests', 'x');
    assert.equal(fs.readFileSync(path.join(dir, '.bobbin', '.gitignore'), 'utf8'), '*\n');
  } finally {
    cleanup(dir);
  }
});

test('@lessons-learned lines of another change are not read', () => {
  const dir = tempDir();
  try {
    L.park(dir, 'other', 'Tests', 'x');
    assert.deepEqual(L.readParked(dir, 'demo'), []);
    assert.equal(L.readParked(dir, 'other').length, 1);
  } finally {
    cleanup(dir);
  }
});

test('@lessons-learned owned is true for openspec/** and false for openspec/changes/** only', () => {
  const a = repoWith('openspec/**');
  const b = repoWith('openspec/changes/**');
  try {
    assert.equal(L.owned(a), true);
    assert.equal(L.owned(b), false);
  } finally {
    cleanup(a);
    cleanup(b);
  }
});

test('@lessons-learned owned is null for an invalid config', () => {
  const dir = tempDir();
  try {
    fs.writeFileSync(path.join(dir, 'bobbin.yaml'), 'components: [');
    assert.equal(L.owned(dir), null);
  } finally {
    cleanup(dir);
  }
});
