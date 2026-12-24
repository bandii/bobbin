'use strict';
// The worker agent's frontmatter and result-block contract, which verify-gate depends on.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'plugin', 'agents', 'bobbin-worker.md');

function split(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text);
  assert.ok(m, 'frontmatter block');
  const front = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
    if (kv) front[kv[1]] = kv[2];
  }
  return {front, body: m[2]};
}

test('@hooks frontmatter names the worker, has no tools line and sets no model', () => {
  const {front} = split(fs.readFileSync(FILE, 'utf8'));
  assert.equal(front.name, 'bobbin-worker');
  assert.ok(!('model' in front), 'the conductor passes the model per call');
  assert.ok(!('tools' in front), 'no tools allowlist, so MCP tools are inherited');
});

test('@worker-skills disallowedTools lists exactly the four tools', () => {
  const {front} = split(fs.readFileSync(FILE, 'utf8'));
  const list = front.disallowedTools.split(',').map((s) => s.trim()).sort();
  assert.deepEqual(list, ['Agent', 'NotebookEdit', 'WebFetch', 'WebSearch']);
});

test('@hooks body defines the result block the gate reads', () => {
  const {body} = split(fs.readFileSync(FILE, 'utf8'));
  for (const s of ['STORY:', 'RESULT:', 'REASON:', 'done', 'blocked', 'failed']) assert.ok(body.includes(s), s);
  assert.match(body, /cd <worktree> &&/);
  assert.match(body, /Never write to git/);
});
