'use strict';
// Every relative link and anchor in the README, the docs and the example points to something.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {stage} = require('../export/helpers/stage.js');

test('@add-opencode-support @opencode-model-overrides the documented opencode.models examples are valid', (t) => {
  const dir = stage();
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const {parseOpencode} = require(path.join(dir, 'lib', 'opencode-models.js'));
  const yaml = require('../../plugin/lib/vendor/js-yaml.js');
  for (const rel of ['docs/quick-start.md', 'docs/design.md']) {
    const markdown = fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8').replace(/\r\n/g, '\n');
    const examples = [...markdown.matchAll(/^```yaml\n([\s\S]*?)^```/gm)]
      .map(([, block]) => yaml.load(block))
      .filter((data) => data.opencode);
    assert.ok(examples.length > 0, `${rel} has no opencode.models example`);
    for (const {opencode} of examples) assert.deepEqual(parseOpencode(opencode).errors, [], rel);
    // The first example is the primary one: it names a model for each role.
    assert.deepEqual(Object.keys(parseOpencode(examples[0].opencode).models), ['worker', 'escalator', 'fixer'], rel);
  }
});

test('@opencode-model-overrides the plugin has no OpenCode model parser', () => {
  const plugin = path.join(__dirname, '..', '..', 'plugin');
  const scripts = fs.readdirSync(plugin, {recursive: true})
    .map((name) => String(name).replace(/\\/g, '/'))
    .filter((name) => name.endsWith('.js'));
  assert.ok(scripts.includes('lib/validate-config.js'));
  for (const name of scripts) {
    assert.ok(!name.endsWith('opencode-models.js'), `plugin/${name} is an OpenCode model parser`);
    const text = fs.readFileSync(path.join(plugin, name), 'utf8');
    assert.doesNotMatch(text, /opencode-models|parseOpencode/, `plugin/${name} uses an OpenCode model parser`);
  }
});

test('@add-opencode-support the documented OpenCode permissions satisfy the setup check', (t) => {
  const dir = stage();
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const {neededRules, parseJsonc, isAllowed} = require(path.join(dir, 'lib', 'setup.js'));
  const quickStart = fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'quick-start.md'), 'utf8')
    .replace(/\r\n/g, '\n');
  const examples = [...quickStart.matchAll(/^```jsonc\n([\s\S]*?)^```/gm)]
    .map(([, block]) => parseJsonc(block))
    .filter((data) => data.permissions);
  assert.equal(examples.length, 1);
  for (const rule of neededRules(null, '/absolute/path/to/bobbin/export/opencode')) {
    assert.ok(isAllowed(examples[0].permissions, rule), `${rule.action} ${rule.resource}`);
  }
});

test('@add-opencode-support every relative link and anchor in the docs exists', () => {
  const root = path.join(__dirname, '..', '..');
  const text = (file) => fs.readFileSync(file, 'utf8');
  // GitHub's heading anchors: lower case, no punctuation, spaces to hyphens.
  const anchors = (file) => [...text(file).replace(/^```[\s\S]*?^```/gm, '').matchAll(/^#+\s+(.+)$/gm)]
    .map(([, h]) => h.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-'));
  const files = ['README.md', 'docs/quick-start.md', 'docs/design.md', 'docs/privacy-and-safety.md', 'docs/examples/compound-engineering.md'];
  for (const rel of files) {
    const from = path.join(root, rel);
    for (const [, target] of text(from).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
      const [file, anchor] = target.split('#');
      const to = file ? path.join(path.dirname(from), file) : from;
      assert.ok(fs.existsSync(to), `${rel} links to missing ${target}`);
      if (anchor) assert.ok(anchors(to).includes(anchor), `${rel} links to missing anchor ${target}`);
    }
  }
});
