'use strict';
// worker-guard end to end: the hook script with real hook input on stdin.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, '..', '..', 'plugin', 'hooks', 'worker-guard.js');

function run(command, extra = {}) {
  const input = {
    session_id: 's', hook_event_name: 'PreToolUse', cwd: 'C:\\repo', tool_name: 'Bash',
    tool_input: { command }, agent_id: 'w1', agent_type: 'bobbin:bobbin-worker', ...extra,
  };
  return spawnSync(process.execPath, [SCRIPT], { input: JSON.stringify(input), encoding: 'utf8' });
}

test('@hooks.worker-guard a worker commit is blocked with the reason on stderr', () => {
  const r = run('cd /repo/.bobbin/worktrees/a.b && git commit -m x');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Workers do not run `git commit`/);
  assert.match(r.stderr, /the conductor commits/);
});

test('@hooks.worker-guard a branch switch gets the git restore hint', () => {
  const r = run('git checkout main');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /git restore <file>/);
});

test('@hooks.worker-guard Conductor commits: the main session is never blocked', () => {
  const r = run('git commit -m x', { agent_type: undefined, agent_id: undefined });
  assert.equal(r.status, 0);
  assert.equal(r.stderr, '');
});

test('@hooks.worker-guard read-only git from a worker and other tools pass', () => {
  assert.equal(run('git status').status, 0);
  assert.equal(run('git commit -m x', { tool_name: 'Edit' }).status, 0);
  const odd = spawnSync(process.execPath, [SCRIPT], { input: '{"agent_type":"bobbin:bobbin-worker","tool_name":"Bash","tool_input":{}}', encoding: 'utf8' });
  assert.equal(odd.status, 0);
});

test('@gate-and-tier-rules.guard a worker git fetch is blocked, git log passes', () => {
  const r = run('git fetch origin');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Workers do not run `git fetch`/);
  assert.match(r.stderr, /only run read-only git/);
  assert.match(r.stderr, /RESULT: blocked/);
  const log = run('git log --oneline -3');
  assert.equal(log.status, 0);
  assert.equal(log.stderr, '');
});

test('@gate-and-tier-rules.guard a blocked global option is named in the reason', () => {
  const r = run('git -c core.pager=less log');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /`git -c <\.\.\.>`/);
});
