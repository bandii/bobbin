'use strict';
// A changed Claude prompt fails here until someone has looked at its OpenCode twin. See AGENTS.md.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PLUGIN = path.join(__dirname, '..', '..', 'plugin');
const FILE = path.join(__dirname, 'prompt-fingerprints.json');

function filesUnder(dir, prefix) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => (e.isDirectory()
    ? filesUnder(path.join(dir, e.name), `${prefix}${e.name}/`)
    : [`${prefix}${e.name}`]));
}

// Line endings do not count, so a checkout with CRLF gives the same value.
function fingerprint(file) {
  const text = fs.readFileSync(path.join(PLUGIN, file), 'utf8').replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);
}

test('every Claude prompt has the fingerprint its OpenCode twin was checked against', () => {
  const recorded = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const prompts = ['agents', 'commands', 'skills'].flatMap((d) => filesUnder(path.join(PLUGIN, d), `${d}/`));
  assert.deepStrictEqual(Object.keys(recorded).sort(), prompts.sort(), 'test/export/prompt-fingerprints.json lists every prompt once');
  const changed = prompts.filter((file) => recorded[file] !== fingerprint(file));
  assert.deepStrictEqual(changed, [], changed.map((file) => `plugin/${file} changed. Update export/opencode/${file}, `
    + `or confirm that it needs no change. Then set "${file}" to "${fingerprint(file)}" in test/export/prompt-fingerprints.json.`).join('\n'));
});
