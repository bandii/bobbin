'use strict';
// The boundary of the OpenCode package in export/opencode/. Nothing here needs an npm install.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {builtinModules} = require('module');

const ROOT = path.join(__dirname, '..', '..');
const EXPORT = path.join(ROOT, 'export', 'opencode');
const PLUGIN = path.join(ROOT, 'plugin');
const SDK = '@opencode/plugin';

const read = (file) => fs.readFileSync(file, 'utf8');
const json = (file) => JSON.parse(read(file));

// node_modules/ holds other people's code, and generated/ is a copy of plugin/, which has its own checks.
function walk(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => {
    if (e.name === 'node_modules' || e.name === 'generated') return [];
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
}

const code = () => walk(EXPORT).filter((f) => /\.(?:[cm]?js|[cm]?ts)$/.test(f));

const specifiers = (text) =>
  [...text.matchAll(/(?:\brequire\s*\(|\bimport\s*\(|\bfrom\b|\bimport\b)\s*(["'`])([^"'`\n]+)\1/g)].map((m) => m[2]);

test('@add-opencode-support the package and its lockfile have the version of the Claude manifest', () => {
  const {version} = json(path.join(PLUGIN, '.claude-plugin', 'plugin.json'));
  const lock = json(path.join(EXPORT, 'package-lock.json'));
  assert.equal(json(path.join(EXPORT, 'package.json')).version, version);
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
});

test('@add-opencode-support the package is MIT with the license text of the repository', () => {
  assert.equal(json(path.join(EXPORT, 'package.json')).license, 'MIT');
  assert.equal(read(path.join(EXPORT, 'LICENSE')), read(path.join(ROOT, 'LICENSE')));
});

test('@publish-opencode the manifest has what npmjs needs', () => {
  const manifest = json(path.join(EXPORT, 'package.json'));
  // Trusted publishing and provenance need the exact repository.
  assert.equal(manifest.name, '@bandii/bobbin');
  assert.equal(manifest.repository.url, 'git+https://github.com/bandii/bobbin.git');
  assert.equal(manifest.repository.directory, 'export/opencode');
  // A scoped package is private by default.
  assert.deepEqual(manifest.publishConfig, {access: 'public'});
  assert.equal('private' in manifest, false);
});

test('@publish-opencode the links of the package readme point to files of this repository', () => {
  const links = [...read(path.join(EXPORT, 'README.md')).matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]);
  const own = links.map((l) => l.match(/^https:\/\/github\.com\/bandii\/bobbin\/blob\/master\/([^#]+)/)?.[1]).filter(Boolean);
  assert.ok(own.length > 0);
  for (const file of own) assert.ok(fs.existsSync(path.join(ROOT, file)), `missing ${file}`);
  // npmjs shows the readme outside the repository, where a relative link leads nowhere.
  assert.deepEqual(links.filter((l) => !l.startsWith('https://')), []);
});

test('@add-opencode-support the pinned SDK is the only dependency', () => {
  const manifest = json(path.join(EXPORT, 'package.json'));
  const tested = json(path.join(EXPORT, 'tested-versions.json'));
  const lock = json(path.join(EXPORT, 'package-lock.json'));
  assert.deepEqual(Object.keys(tested).sort(), ['opencode', 'opencodePlugin']);
  assert.deepEqual(manifest.dependencies, {[SDK]: tested.opencodePlugin});
  assert.match(tested.opencodePlugin, /^\d+\.\d+\.\d+$/);
  for (const field of ['devDependencies', 'peerDependencies', 'optionalDependencies', 'bundleDependencies', 'bundledDependencies']) {
    assert.equal(field in manifest, false, `package.json has ${field}`);
  }
  assert.deepEqual(lock.packages[''].dependencies, manifest.dependencies);
  assert.equal(lock.packages[`node_modules/${SDK}`].version, tested.opencodePlugin);
});

test('@add-opencode-support git ignores the copied code and the installed packages', () => {
  const lines = read(path.join(EXPORT, '.gitignore')).split(/\r?\n/);
  for (const line of ['generated/', 'node_modules/']) assert.ok(lines.includes(line), `.gitignore does not list ${line}`);
});

test('@add-opencode-support index.ts imports only the SDK, Node built-ins and package files', () => {
  const builtins = new Set(builtinModules);
  const found = specifiers(read(path.join(EXPORT, 'index.ts')));
  assert.ok(found.includes(SDK), 'index.ts does not import the SDK');
  const bad = found.filter((spec) => {
    if (spec === SDK || builtins.has(spec.replace(/^node:/, ''))) return false;
    if (!spec.startsWith('.')) return true;
    const rel = path.relative(EXPORT, path.resolve(EXPORT, spec));
    return rel.startsWith('..') || path.isAbsolute(rel) || rel.split(path.sep).includes('node_modules');
  });
  assert.deepEqual(bad, []);
});

test('@add-opencode-support only index.ts loads the SDK', () => {
  const bad = code()
    .filter((f) => path.relative(EXPORT, f) !== 'index.ts')
    .filter((f) => specifiers(read(f)).some((spec) => spec === SDK || spec.startsWith(`${SDK}/`)));
  assert.deepEqual(bad, []);
});

test('@opencode-model-overrides only the config reader of the package reads the shared config checks', () => {
  const reader = path.join('lib', 'config.js');
  const bad = [];
  for (const file of code()) {
    const name = path.relative(EXPORT, file);
    const text = read(file);
    // The model parser belongs to this package, not to the shared copy.
    if (specifiers(text).some((spec) => /generated\/lib\/opencode-models/.test(spec))) bad.push(name);
    if (name === reader || !specifiers(text).some((spec) => /validate-config/.test(spec))) continue;
    // The limits of the verify gate are the only other thing a file may take from the validator.
    const rest = text.replace(/\{\s*DEFAULTS\s*\}\s*=\s*require\(\s*'[^']*validate-config\.js'\s*\)/g, '');
    if (specifiers(rest).some((spec) => /validate-config/.test(spec))) bad.push(name);
  }
  assert.ok(fs.existsSync(path.join(EXPORT, reader)));
  assert.ok(fs.existsSync(path.join(EXPORT, 'lib', 'opencode-models.js')));
  assert.deepEqual(bad, []);
});

test('@add-opencode-support the export opens no network connection', () => {
  const loads = /(?:\brequire\s*\(|\bimport\s*\(|\bfrom\s|\bimport\s)\s*["'`](?:node:)?(?:https?|http2|net|tls|dgram|dns)(?:\/[^"'`]*)?["'`]/;
  const callsOut = /\b(?:curl|wget|Invoke-WebRequest|Invoke-RestMethod|Start-BitsTransfer)\b/;
  const gitOverTheWire = /\bgit\b[^\n]{0,40}\b(?:push|fetch|pull|clone|ls-remote)\b/;
  const files = code();
  assert.ok(files.some((f) => f.endsWith('index.ts')), 'the entrypoint is part of the check');
  for (const file of files) {
    const text = read(file);
    assert.doesNotMatch(text, loads, `${file} loads a network module`);
    assert.doesNotMatch(text, /\bfetch\s*\(/, `${file} calls fetch`);
    assert.doesNotMatch(text, /\b(?:XMLHttpRequest|WebSocket|EventSource)\b/, `${file} opens a network connection`);
    assert.doesNotMatch(text, callsOut, `${file} runs a download or upload program`);
    assert.doesNotMatch(text, gitOverTheWire, `${file} runs a git command that reaches a remote`);
  }
  // Prompts name the git commands they forbid, so only the download tools are checked there.
  for (const file of walk(EXPORT).filter((f) => f.endsWith('.md'))) {
    assert.doesNotMatch(read(file), callsOut, `${file} tells the model to run a download or upload program`);
  }
});

test('@add-opencode-support no file in plugin/ names export/ or the SDK', () => {
  const files = walk(PLUGIN);
  assert.ok(files.length > 0);
  const bad = files.filter((f) => /\bexport[\\/]|@opencode\/plugin/.test(read(f)));
  assert.deepEqual(bad, []);
});
