'use strict';
// The report script end to end: spawned against a temp repository and a fake projects folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { git } = require('../../plugin/lib/git.js');
const { slug } = require('../../plugin/lib/transcripts.js');

const PLUGIN = path.join(__dirname, '..', '..', 'plugin');
const SCRIPT = path.join(PLUGIN, 'scripts', 'report.js');

const TASKS = [
  '## 1. One', 'Story: one', 'Paths: src/one/**', 'Acceptance: ok', '', '- [ ] 1.1 first', '',
].join('\n');

function setup() {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-report-')));
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  git(['config', 'commit.gpgsign', 'false'], repo);
  fs.mkdirSync(path.join(repo, 'openspec', 'changes', 'demo'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'openspec', 'changes', 'archive'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'openspec', 'changes', 'demo', 'tasks.md'), TASKS);
  fs.writeFileSync(path.join(repo, '.gitignore'), '.bobbin/\n');
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  // a fake projects folder with one conductor session for the change
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-cfg-'));
  const dir = path.join(cfg, 'projects', slug(repo));
  fs.mkdirSync(dir, { recursive: true });
  const lines = [
    { type: 'queue-operation', timestamp: '2026-01-01T00:00:00Z', content: '/bobbin:run demo' },
    { type: 'assistant', timestamp: '2026-01-01T00:01:00Z', message: { id: 'm1', model: 'claude-haiku-5-5', usage: { input_tokens: 10, output_tokens: 5 }, content: [{ type: 'text', text: 'hi' }] } },
  ];
  fs.writeFileSync(path.join(dir, 's1.jsonl'), `${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
  return { repo, cfg };
}

const cleanup = (...dirs) => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true }));

function run(env, cwd, args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: env.cfg },
  });
}

test('@report.command Report printed: exit 0, the report on stdout, no file changed', (t) => {
  const s = setup();
  t.after(() => cleanup(s.repo, s.cfg));
  const r = run(s, s.repo, ['demo']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /# Bobbin run report: demo/);
  assert.match(r.stdout, /## Stories/);
  assert.equal(git(['status', '--porcelain'], s.repo).trim(), '');
});

test('@report.command Unknown change: exit 1 and the known changes listed', (t) => {
  const s = setup();
  t.after(() => cleanup(s.repo, s.cfg));
  const r = run(s, s.repo, ['nope']);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Unknown change "nope"/);
  assert.match(r.stdout, /- demo/);
  assert.doesNotMatch(r.stdout, /archive/);
});

test('@report.command Run from a worktree: same output as from the main checkout', (t) => {
  const s = setup();
  t.after(() => cleanup(s.repo, s.cfg));
  const wt = path.join(s.repo, '.bobbin', 'epics', 'demo');
  git(['worktree', 'add', '-q', '-b', 'bobbin/demo', wt], s.repo);
  const a = run(s, s.repo, ['demo']);
  const b = run(s, wt, ['demo']);
  assert.equal(b.status, 0, b.stderr);
  assert.equal(b.stdout, a.stdout);
});

test('@report.command Save: the file holds the printed report and the date', (t) => {
  const s = setup();
  t.after(() => cleanup(s.repo, s.cfg));
  const r = run(s, s.repo, ['demo', '--save']);
  assert.equal(r.status, 0, r.stderr);
  const file = fs.readFileSync(path.join(s.repo, 'openspec', 'changes', 'demo', 'bobbin-report.md'), 'utf8');
  assert.match(file, /^Saved on \d{4}-\d{2}-\d{2}\n/);
  assert.ok(file.endsWith(r.stdout));
});

test('@report.command bad arguments exit 2', (t) => {
  const s = setup();
  t.after(() => cleanup(s.repo, s.cfg));
  for (const args of [[], ['demo', 'extra'], ['demo', '--bogus'], ['bad name!']]) {
    assert.equal(run(s, s.repo, args).status, 2, JSON.stringify(args));
  }
});

test('@report.command report.md keeps its argument-hint, names the script and is no placeholder', () => {
  const text = fs.readFileSync(path.join(PLUGIN, 'commands', 'report.md'), 'utf8');
  assert.match(text, /^argument-hint: <change> \[--save\]$/m);
  assert.match(text, /scripts\/report\.js/);
  assert.doesNotMatch(text, /placeholder/i);
});

test('@drop-models-json.report the report command and its conductor line do not mention cost', () => {
  const cmd = fs.readFileSync(path.join(PLUGIN, 'commands', 'report.md'), 'utf8');
  assert.doesNotMatch(cmd, /cost/i);
  const skill = fs.readFileSync(path.join(PLUGIN, 'skills', 'conductor', 'SKILL.md'), 'utf8');
  const line = skill.split(/\r?\n/).find((l) => l.includes('/bobbin:report'));
  assert.ok(line);
  assert.doesNotMatch(line, /cost/i);
});
