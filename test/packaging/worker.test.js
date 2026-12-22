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

test('@hooks.worker frontmatter names the worker, has no tools line and sets no model', () => {
  const {front} = split(fs.readFileSync(FILE, 'utf8'));
  assert.equal(front.name, 'bobbin-worker');
  assert.ok(!('model' in front), 'the conductor passes the model per call');
  assert.ok(!('tools' in front), 'no tools allowlist, so MCP tools are inherited');
});

test('@worker-mcp.worker frontmatter has no tools line', () => {
  const {front} = split(fs.readFileSync(FILE, 'utf8'));
  assert.ok(!('tools' in front));
});

test('@worker-skills.worker disallowedTools lists exactly the four tools', () => {
  const {front} = split(fs.readFileSync(FILE, 'utf8'));
  const list = front.disallowedTools.split(',').map((s) => s.trim()).sort();
  assert.deepEqual(list, ['Agent', 'NotebookEdit', 'WebFetch', 'WebSearch']);
});

test('@agent-notes.brief body has the skill rule', () => {
  const {body} = split(fs.readFileSync(FILE, 'utf8'));
  assert.match(body, /Use skills as the conductor's Skills section says/);
  assert.match(body, /`bobbin:` skills are always blocked/);
  assert.match(body, /A skill does not lift these rules/);
});

test('@agent-notes.settle body tells the worker to let hooks, formatters and linters finish', () => {
  const {body} = split(fs.readFileSync(FILE, 'utf8'));
  assert.match(body, /Let hooks and linters finish/);
  assert.match(body, /IDE hooks, formatters and linters/);
  assert.match(body, /until two checks in a row/);
  assert.match(body, /run them again/);
});

test('@worker-mcp.worker body has the MCP rule', () => {
  const {body} = split(fs.readFileSync(FILE, 'utf8'));
  assert.match(body, /MCP/);
  assert.match(body, /RESULT: blocked/);
  assert.match(body, /conductor/);
});

test('@hooks.worker body defines the result block the gate reads', () => {
  const {body} = split(fs.readFileSync(FILE, 'utf8'));
  for (const s of ['STORY:', 'RESULT:', 'REASON:', 'done', 'blocked', 'failed']) assert.ok(body.includes(s), s);
  assert.match(body, /cd <worktree> &&/);
  assert.match(body, /Never write to git/);
});

test('@gate-and-tier-rules.guard the worker is told that only read-only git and git restore are allowed', () => {
  const {body} = split(fs.readFileSync(FILE, 'utf8'));
  assert.match(body, /Only read-only git is allowed/);
  assert.match(body, /git restore <file>/);
});

test('@epic-execution.headless worker runs steps exactly as shown and explores with file tools', () => {
  const body = fs.readFileSync(path.join(__dirname, '..', '..', 'plugin', 'agents', 'bobbin-worker.md'), 'utf8');
  assert.match(body, /exactly as the conductor shows it/);
  assert.match(body, /Do not use `ls`, `cat`, `pwd`, `mkdir`/);
});

test('@epic-test-tags.brief-scan rule 3 names the change tag and keeps old tags', () => {
  const {body} = split(fs.readFileSync(FILE, 'utf8'));
  const rule = /^3\. .*$/m.exec(body)[0];
  assert.match(rule, /change tag/);
  assert.match(rule, /another change already on a test stays/);
});
