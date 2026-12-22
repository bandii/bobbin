'use strict';
// The plugin folder holds every part of the inventory and nothing that would need a shell or npm.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const PLUGIN = path.join(__dirname, '..', '..', 'plugin');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    out.push(path.relative(PLUGIN, p).replace(/\\/g, '/'));
    if (e.isDirectory()) walk(p, out);
  }
  return out;
}

const files = walk(PLUGIN);

test('no shell scripts, package.json or node_modules in plugin/', () => {
  const bad = files.filter((f) => /\.(sh|ps1)$/i.test(f) || /(^|\/)(package\.json|node_modules)$/.test(f));
  assert.deepEqual(bad, []);
});

test('@guided-flow @setup-command every inventory part is present', () => {
  const required = [
    '.claude-plugin/plugin.json',
    'commands/setup.md', 'commands/run.md', 'commands/report.md', 'commands/go.md',
    'scripts/go.js', 'scripts/setup.js',
    'skills/bobbin-scan/SKILL.md', 'skills/planning/SKILL.md', 'skills/conductor/SKILL.md',
    'agents/bobbin-worker.md',
    'hooks/hooks.json', 'hooks/verify-gate.js', 'hooks/worker-guard.js', 'hooks/archive-gate.js',
    'scripts/tier.js', 'scripts/stories.js', 'scripts/epic.js', 'scripts/report.js',
    'scripts/scan.js',
    'tested-versions.json',
  ];
  assert.deepEqual(required.filter((f) => !files.includes(f)), []);
});

test('@drop-models-json models.json is gone and no plugin code refers to it', () => {
  assert.equal(fs.existsSync(path.join(PLUGIN, 'models.json')), false);
  const bad = files
    .filter((f) => f.endsWith('.js') && !f.startsWith('lib/vendor/') && !f.includes('/vendor/'))
    .filter((f) => /models\.json|loadModels/.test(fs.readFileSync(path.join(PLUGIN, f), 'utf8')));
  assert.deepEqual(bad, []);
});

test('scripts and hooks require only Node built-ins or relative paths inside plugin/', () => {
  const builtins = new Set(require('module').builtinModules);
  const bad = [];
  for (const rel of files.filter((f) => /^(scripts|hooks)\/.*\.js$/.test(f))) {
    const file = path.join(PLUGIN, rel);
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/\brequire\(\s*(['"`])([^'"`]*)\1\s*\)/g)) {
      const spec = m[2];
      let ok;
      if (spec.startsWith('.')) {
        const target = path.resolve(path.dirname(file), spec);
        const rel2 = path.relative(PLUGIN, target);
        ok = !rel2.startsWith('..') && !path.isAbsolute(rel2);
      } else {
        ok = builtins.has(spec.replace(/^node:/, ''));
      }
      if (!ok) bad.push(`${rel}: require('${spec}')`);
    }
  }
  assert.deepEqual(bad, []);
});

test('@report the inventory lists the report script and the require check covers it', () => {
  assert.ok(files.includes('scripts/report.js'));
  assert.ok(files.filter((f) => /^(scripts|hooks)\/.*\.js$/.test(f)).includes('scripts/report.js'));
});

test('@scan the inventory lists the scan script and the require check covers it', () => {
  assert.ok(files.includes('scripts/scan.js'));
  assert.ok(files.filter((f) => /^(scripts|hooks)\/.*\.js$/.test(f)).includes('scripts/scan.js'));
});

test('plugin and marketplace names make the install id bobbin@bobbin', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8'));
  const market = JSON.parse(fs.readFileSync(path.join(PLUGIN, '..', '.claude-plugin', 'marketplace.json'), 'utf8'));
  assert.equal(manifest.name, 'bobbin');
  assert.equal(market.name, 'bobbin');
  assert.deepEqual(market.plugins.map((p) => [p.name, p.source]), [['bobbin', './plugin']]);
});

test('@setup-without-installer the license is MIT in the repository root and the plugin folder', () => {
  const rootLicense = fs.readFileSync(path.join(PLUGIN, '..', 'LICENSE'), 'utf8');
  const pluginLicense = fs.readFileSync(path.join(PLUGIN, 'LICENSE'), 'utf8');
  assert.equal(pluginLicense, rootLicense);
  assert.ok(rootLicense.startsWith('MIT License'));
  assert.ok(rootLicense.includes('Copyright (c) 2026 bandii'));
  const manifest = JSON.parse(fs.readFileSync(path.join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.equal(manifest.license, 'MIT');
  assert.ok(fs.existsSync(path.join(PLUGIN, 'lib', 'vendor', 'js-yaml.LICENSE')));
});

test('the worker agent is named bobbin-worker', () => {
  const text = fs.readFileSync(path.join(PLUGIN, 'agents', 'bobbin-worker.md'), 'utf8');
  assert.match(text, /^---\r?\nname: bobbin-worker\r?\n/);
});
