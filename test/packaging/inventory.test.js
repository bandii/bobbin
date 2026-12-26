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

test('@guided-flow @setup-command @compact-between-steps every inventory part is present', () => {
  const required = [
    '.claude-plugin/plugin.json',
    'commands/setup.md', 'commands/run.md', 'commands/report.md', 'commands/go.md',
    'scripts/go.js', 'scripts/setup.js',
    'skills/bobbin-scan/SKILL.md', 'skills/planning/SKILL.md', 'skills/conductor/SKILL.md',
    'agents/bobbin-worker.md',
    'hooks/hooks.json', 'hooks/verify-gate.js', 'hooks/worker-guard.js', 'hooks/archive-gate.js',
    'hooks/compact.js',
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

test('@publishing-info the manifests hold the listing fields and their file links exist', () => {
  const root = path.join(PLUGIN, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8'));
  const market = JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin', 'marketplace.json'), 'utf8'));
  const repo = 'https://github.com/bandii/bobbin';

  assert.equal(manifest.displayName, 'Bobbin');
  assert.equal(manifest.author.name, 'bandii');
  assert.equal(manifest.author.url, 'https://github.com/bandii');
  assert.equal(manifest.homepage, repo);
  assert.equal(manifest.repository, repo);
  assert.equal(manifest.documentationUrl, `${repo}/blob/master/docs/quick-start.md`);
  assert.equal(manifest.supportUrl, `${repo}/issues`);
  assert.equal(manifest.privacyPolicyUrl, `${repo}/blob/master/docs/privacy-and-safety.md`);
  assert.equal(market.owner.name, 'bandii');
  assert.equal(market.owner.url, 'https://github.com/bandii');
  assert.equal(market.plugins[0].category, 'development');
  assert.deepEqual(market.plugins[0].tags, ['openspec', 'worktrees', 'testing']);

  assert.equal('version' in market, false);
  assert.deepEqual(market.plugins.filter((p) => 'version' in p), []);

  const entries = [];
  const collect = (value) => {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      entries.push([key, child]);
      collect(child);
    }
  };
  collect(manifest);
  collect(market);
  assert.deepEqual(entries.filter(([key]) => key === 'email'), []);

  const prefix = `${repo}/blob/master/`;
  const linked = entries
    .filter(([, value]) => typeof value === 'string' && value.startsWith(prefix))
    .map(([, value]) => value.slice(prefix.length));
  assert.ok(linked.length > 0);
  assert.deepEqual(linked.filter((file) => !fs.existsSync(path.join(root, file))), []);
});

test('the worker agent is named bobbin-worker', () => {
  const text = fs.readFileSync(path.join(PLUGIN, 'agents', 'bobbin-worker.md'), 'utf8');
  assert.match(text, /^---\r?\nname: bobbin-worker\r?\n/);
});
