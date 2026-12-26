'use strict';
// Each hook script starts on a fresh machine (no node_modules anywhere) and lets a call through
// that it has no reason to block. Blocking behavior is tested per hook in <hook>.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');

const PLUGIN = path.join(__dirname, '..', '..', 'plugin');

const SAMPLES = {
  'verify-gate.js': {
    // the main session stopping: no agent_type
    session_id: 's1', hook_event_name: 'SubagentStop', cwd: 'C:\\repo', stop_hook_active: false,
    last_assistant_message: 'All done.', some_future_field: 1,
  },
  'worker-guard.js': {
    session_id: 's1', hook_event_name: 'PreToolUse', cwd: '/c/repo', tool_name: 'Bash',
    tool_input: {command: 'git status'}, agent_id: 'a1', agent_type: 'bobbin:bobbin-worker',
  },
  'archive-gate.js': {
    session_id: 's1', hook_event_name: 'UserPromptSubmit', cwd: '/home/dev/repo',
    prompt: 'hello',
  },
};

test('@worker-skills hooks.json registers the three scripts in exec form', () => {
  const {hooks} = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'hooks', 'hooks.json'), 'utf8'));
  const entry = (event) => hooks[event][0].hooks[0];
  assert.deepEqual(entry('SubagentStop').args, ['${CLAUDE_PLUGIN_ROOT}/hooks/verify-gate.js']);
  assert.equal(hooks.PreToolUse[0].matcher, 'Bash|mcp__.*|Skill');
  assert.deepEqual(entry('PreToolUse').args, ['${CLAUDE_PLUGIN_ROOT}/hooks/worker-guard.js']);
  assert.deepEqual(entry('UserPromptSubmit').args, ['${CLAUDE_PLUGIN_ROOT}/hooks/archive-gate.js']);
  for (const e of ['SubagentStop', 'PreToolUse', 'UserPromptSubmit']) assert.equal(entry(e).command, 'node');
});

test('@compact-between-steps the module stands next to the three guards', () => {
  const config = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'hooks', 'hooks.json'), 'utf8'));
  assert.deepEqual(config.modules, ['./compact.js']);
  assert.ok(fs.existsSync(path.join(PLUGIN, 'hooks', 'compact.js')));
  assert.deepEqual(Object.keys(config.hooks), ['SubagentStop', 'PreToolUse', 'UserPromptSubmit']);
  const scripts = Object.values(config.hooks).flatMap((groups) => groups.flatMap((g) => g.hooks));
  assert.deepEqual(
    scripts.map((h) => [h.type, h.command, path.posix.basename(h.args[0])]),
    Object.keys(SAMPLES).map((script) => ['command', 'node', script]),
  );
});

test('each hook script runs from a copy with no node_modules and exits 0', () => {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-plugin-'));
  try {
    fs.cpSync(PLUGIN, copy, {recursive: true});
    assert.ok(!fs.existsSync(path.join(copy, 'node_modules')));
    for (const [script, input] of Object.entries(SAMPLES)) {
      for (const stdin of [JSON.stringify(input), '']) {
        const r = spawnSync(process.execPath, [path.join(copy, 'hooks', script)], {
          input: stdin, encoding: 'utf8', cwd: os.tmpdir(), env: {...process.env, NODE_PATH: ''},
        });
        assert.equal(r.status, 0, `${script}: ${r.stderr}`);
        assert.equal(r.stderr, '', script);
      }
    }
  } finally {
    fs.rmSync(copy, {recursive: true, force: true});
  }
});
