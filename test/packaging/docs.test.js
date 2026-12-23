'use strict';
// The design page describes the component fixer, what counts as friction, and the landing call.
// Every relative link and anchor in the README, the docs and the example points to something.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const DESIGN = fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'design.md'), 'utf8');

test('@component-fixer the design page describes the component fixer and friction', () => {
  assert.match(DESIGN, /component can set its own `fixer`/);
  assert.match(DESIGN, /top-level `fixer` must then be set/);
  assert.match(DESIGN, /same model[\s\S]{0,40}warning/);
  assert.match(DESIGN, /component fixer gets one attempt/);
  assert.match(DESIGN, /top-level `fixer` follows/);
  assert.match(DESIGN, /worker fixes itself[\s\S]{0,60}not friction/);
});

test('the design page holds the third-party check and every tool Bobbin uses', () => {
  const start = DESIGN.indexOf('### Third-party tools');
  assert.ok(start >= 0, 'no third-party section');
  const section = DESIGN.slice(start);
  // The two questions every third-party tool must answer before it goes in.
  assert.match(section, /telemetry/i);
  assert.match(section, /license/i);
  for (const tool of ['OpenSpec', 'js-yaml', 'npm registry']) {
    assert.ok(section.includes(tool), `the table does not name ${tool}`);
  }
  // The rule an agent must follow lives where the agents read it.
  const config = fs.readFileSync(path.join(__dirname, '..', '..', 'openspec', 'config.yaml'), 'utf8');
  assert.match(config, /Third-party tools:/);
});

test('the design page describes the landing call', () => {
  assert.match(DESIGN, /`tier\.js land`/);
});

test('every relative link and anchor in the docs exists', () => {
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
