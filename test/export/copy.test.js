'use strict';
// The copy of the shared code into the OpenCode package, and the packed file.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {execSync, execFileSync, spawnSync} = require('child_process');
const {stage} = require('./helpers/stage.js');

const ROOT = path.join(__dirname, '..', '..');
const EXPORT = path.join(ROOT, 'export', 'opencode');
const PLUGIN = path.join(ROOT, 'plugin');
const {copyShared} = require(path.join(EXPORT, 'scripts', 'prepack.js'));

function tmp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-copy-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  return dir;
}

function write(root, file, text) {
  fs.mkdirSync(path.dirname(path.join(root, file)), {recursive: true});
  fs.writeFileSync(path.join(root, file), text);
}

// Relative paths with "/", sorted.
function list(dir, base = dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? list(full, base) : [path.relative(base, full).split(path.sep).join('/')];
  }).sort();
}

// A small plugin/ and package of their own, so a test can change the sources.
function sources(t, {own = '1.0.0', claude = '1.0.0'} = {}) {
  const root = tmp(t);
  const plugin = path.join(root, 'plugin');
  const target = path.join(root, 'package');
  write(plugin, '.claude-plugin/plugin.json', JSON.stringify({version: claude}));
  write(plugin, 'lib/a.js', 'a1\n');
  write(plugin, 'lib/vendor/v.LICENSE', 'license\n');
  write(plugin, 'scripts/s.js', 's1\n');
  write(plugin, 'tested-versions.json', '{}\n');
  write(plugin, 'hooks/h.js', 'not shared\n');
  write(target, 'package.json', JSON.stringify({version: own}));
  const copy = () => copyShared(target, {plugin, manifest: path.join(target, 'package.json')});
  return {plugin, generated: path.join(target, 'generated'), copy};
}

test('@add-opencode-support the copy holds lib, scripts and the tested versions, unchanged', (t) => {
  const {generated, copy} = sources(t);
  copy();
  assert.deepEqual(list(generated), ['lib/a.js', 'lib/vendor/v.LICENSE', 'scripts/s.js', 'tested-versions.json']);
  assert.equal(fs.readFileSync(path.join(generated, 'lib', 'a.js'), 'utf8'), 'a1\n');
});

test('@add-opencode-support a new copy follows changed and removed sources', (t) => {
  const {plugin, generated, copy} = sources(t);
  copy();
  write(plugin, 'lib/a.js', 'a2\n');
  fs.rmSync(path.join(plugin, 'scripts', 's.js'));
  write(generated, 'lib/stale.js', 'stale\n');
  copy();
  assert.equal(fs.readFileSync(path.join(generated, 'lib', 'a.js'), 'utf8'), 'a2\n');
  assert.deepEqual(list(generated), ['lib/a.js', 'lib/vendor/v.LICENSE', 'tested-versions.json']);
});

test('@add-opencode-support a missing source stops the copy and leaves no old file of it', (t) => {
  for (const missing of ['lib', 'scripts', 'tested-versions.json']) {
    const {plugin, generated, copy} = sources(t);
    copy();
    fs.rmSync(path.join(plugin, missing), {recursive: true});
    assert.throws(copy, {code: 'ENOENT'}, missing);
    assert.equal(fs.existsSync(path.join(generated, missing)), false, missing);
  }
});

test('@add-opencode-support different versions stop the copy and name both', (t) => {
  const {generated, copy} = sources(t, {own: '1.0.1', claude: '1.0.0'});
  write(generated, 'old.js', 'old\n');
  assert.throws(copy, (err) => err.message.includes('1.0.1') && err.message.includes('1.0.0'));
  assert.deepEqual(list(generated), ['old.js']);
});

test('@add-opencode-support the packed package holds a fresh copy and runs outside the repository', (t) => {
  // A copy of the working files, so the repository is never written and uncommitted files are packed.
  const clone = tmp(t);
  const skip = (from) => !['node_modules', 'generated'].includes(path.basename(from));
  for (const dir of ['plugin', path.join('export', 'opencode')]) {
    fs.cpSync(path.join(ROOT, dir), path.join(clone, dir), {recursive: true, filter: skip});
  }
  const pack = path.join(clone, 'export', 'opencode');
  write(pack, 'generated/stale.js', 'stale\n');
  execSync('npm pack', {
    cwd: pack,
    stdio: 'pipe',
    env: {
      ...process.env,
      npm_config_cache: path.join(clone, 'cache'),
      npm_config_offline: 'true',
      npm_config_update_notifier: 'false',
      npm_config_ignore_scripts: 'false',
    },
  });
  const archives = fs.readdirSync(pack).filter((f) => f.endsWith('.tgz'));
  assert.equal(archives.length, 1);

  const outside = tmp(t);
  fs.copyFileSync(path.join(pack, archives[0]), path.join(outside, 'package.tgz'));
  // A relative name: GNU tar reads a drive letter as a remote host.
  execFileSync('tar', ['-xzf', 'package.tgz'], {cwd: outside});
  const unpacked = path.join(outside, 'package');

  const staged = stage();
  t.after(() => fs.rmSync(staged, {recursive: true, force: true}));
  const files = list(unpacked);
  assert.deepEqual(files, list(staged));
  for (const file of ['package.json', 'README.md', 'LICENSE', 'index.ts', 'tested-versions.json']) {
    assert.ok(files.includes(file), `${file} is not packed`);
  }
  const shared = ['lib', 'scripts'].flatMap((d) => list(path.join(PLUGIN, d)).map((f) => `${d}/${f}`));
  shared.push('tested-versions.json');
  assert.deepEqual(list(path.join(unpacked, 'generated')), shared.sort());
  for (const file of shared) {
    assert.ok(fs.readFileSync(path.join(unpacked, 'generated', file)).equals(fs.readFileSync(path.join(PLUGIN, file))), `${file} differs`);
  }

  const repo = tmp(t);
  execFileSync('git', ['init', '--quiet'], {cwd: repo});
  const start = (script, args) => {
    const run = spawnSync(process.execPath, [path.join(unpacked, 'generated', 'scripts', script), ...args], {
      cwd: repo,
      encoding: 'utf8'
    });
    assert.equal(run.stderr, '', script);
    const result = JSON.parse(run.stdout);
    assert.doesNotMatch(String(result.error), /Cannot find module/, script);
    return {status: run.status, result};
  };
  const epic = start('epic.js', ['lessons', 'demo']);
  assert.equal(epic.status, 0);
  assert.equal(epic.result.ok, true);
  // The empty repository has nothing to verify; the answer shows that the script and its modules loaded.
  const tier = start('tier.js', ['full', 'demo']);
  assert.equal(tier.result.ok, false);
});
