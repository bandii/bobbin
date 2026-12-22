'use strict';
// verify-gate end to end: the hook script against a real repository with a story worktree.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');
const {git} = require('../../plugin/lib/git.js');

const SCRIPT = path.join(__dirname, '..', '..', 'plugin', 'hooks', 'verify-gate.js');
const ID = 'demo.parser';

function setup() {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-vg-')));
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  git(['config', 'commit.gpgsign', 'false'], repo);
  const config = {
    components: {
      app: {
        paths: ['**'],
        tests: ['test/**'],
        story: [{
          name: 'check',
          cmd: [process.execPath, '-e', "process.exit(require('fs').existsSync('green') ? 0 : (console.error('red: no green file for ' + process.argv[1]), 1))", '{id}']
        }],
      },
    },
    retries: {max_failed_verifications: 3},
  };
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), JSON.stringify(config, null, 2)); // JSON is YAML
  fs.mkdirSync(path.join(repo, 'src'));
  fs.writeFileSync(path.join(repo, 'src', 'a.js'), 'a\n');
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  fs.mkdirSync(path.join(repo, '.bobbin'));
  fs.writeFileSync(path.join(repo, '.bobbin', '.gitignore'), '*\n');
  const wt = path.join(repo, '.bobbin', 'worktrees', ID);
  git(['worktree', 'add', '-q', '-b', `bobbin-story/${ID}`, wt], repo);
  return {repo, wt};
}

function stop(repo, agentId, result = 'done') {
  const input = {
    session_id: 's', hook_event_name: 'SubagentStop', cwd: repo, stop_hook_active: false,
    agent_id: agentId, agent_type: 'bobbin:bobbin-worker',
    last_assistant_message: `Work finished.\nSTORY: ${ID}\nRESULT: ${result}\nREASON: x`,
  };
  return spawnSync(process.execPath, [SCRIPT], {input: JSON.stringify(input), encoding: 'utf8', cwd: repo});
}

test('@epic-test-tags.guard @hooks.verify-gate red steps block, the budget ends in RESULT: failed, a green tagged story passes', (t) => {
  const {repo, wt} = setup();
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  const counter = (id) => path.join(repo, '.bobbin', 'gate', `${id}.json`);

  fs.writeFileSync(path.join(wt, 'src', 'a.js'), 'changed\n');
  let r = stop(repo, 'a1');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /story step "check" failed \(exit 1\) for demo\.parser/);
  assert.match(r.stderr, /red: no green file for demo\.parser/);
  assert.match(r.stderr, /failed check 1 of 3/);

  r = stop(repo, 'a1');
  assert.match(r.stderr, /failed check 2 of 3/);
  r = stop(repo, 'a1');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /finish with RESULT: failed/);
  r = stop(repo, 'a1', 'failed');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(fs.readFileSync(counter('a1'), 'utf8')).exhausted, true);

  // A new attempt (new agent id): fails once, then passes with a tagged test, and its counter goes.
  r = stop(repo, 'a2');
  assert.equal(r.status, 2);
  assert.ok(fs.existsSync(counter('a2')));
  fs.writeFileSync(path.join(wt, 'green'), '');
  r = stop(repo, 'a2');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no tagged tests for demo \(story demo\.parser\)/);
  fs.mkdirSync(path.join(wt, 'test'));
  fs.writeFileSync(path.join(wt, 'test', 'a.test.js'), "test('@demo parses', () => {});\n");
  r = stop(repo, 'a2');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.equal(fs.existsSync(counter('a2')), false);
});

test('@hooks.verify-gate the gate reads bobbin.yaml from the main checkout, not the worktree', (t) => {
  const {repo, wt} = setup();
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  // The worker weakens its own copy of the config; the gate still runs the main checkout's step.
  fs.writeFileSync(path.join(wt, 'bobbin.yaml'), JSON.stringify({components: {app: {paths: ['**']}}}));
  const r = stop(repo, 'b1');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /step "check" failed/);
});

test('@hooks.verify-gate a missing worktree and a stop outside any repository block instead of crashing', (t) => {
  const {repo} = setup();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-vg-out-'));
  t.after(() => {
    fs.rmSync(repo, {recursive: true, force: true});
    fs.rmSync(outside, {recursive: true, force: true});
  });
  const input = (cwd, id) => JSON.stringify({
    hook_event_name: 'SubagentStop', cwd, agent_id: 'c1', agent_type: 'bobbin:bobbin-worker',
    last_assistant_message: `STORY: ${id}\nRESULT: done`,
  });
  let r = spawnSync(process.execPath, [SCRIPT], {input: input(repo, 'demo.other'), encoding: 'utf8'});
  assert.equal(r.status, 2);
  assert.match(r.stderr, /No worktree for story demo\.other/);
  r = spawnSync(process.execPath, [SCRIPT], {input: input(outside, ID), encoding: 'utf8'});
  assert.equal(r.status, 2);
  assert.match(r.stderr, /could not find the repository/);
});

test('@hooks.verify-gate hooks.json gives verify-gate a 3600 second time limit', () => {
  const file = path.join(__dirname, '..', '..', 'plugin', 'hooks', 'hooks.json');
  const {hooks} = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(hooks.SubagentStop[0].hooks[0].timeout, 3600);
});
