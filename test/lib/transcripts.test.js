'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const T = require('../../plugin/lib/transcripts');

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-tr-'));
}

function jsonl(file, lines) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n');
}

const user = (text, ts) => ({type: 'user', timestamp: ts, message: {role: 'user', content: text}});
const asst = (id, model, usage, content, ts) => ({
  type: 'assistant', timestamp: ts, message: {id, model, usage, content: content || [{type: 'text', text: 'x'}]},
});
const tool = (id, name, input, mid, ts) => asst(mid, 'claude-haiku-5-5', {
  input_tokens: 1,
  output_tokens: 1
}, [{type: 'tool_use', id, name, input}], ts);

test('@report slug and projectsDir', () => {
  assert.strictEqual(T.slug('D:\\repo\\bobbin'), 'D--repo-bobbin');
  assert.strictEqual(T.slug('/home/a/my.repo'), '-home-a-my-repo');
  assert.strictEqual(T.projectsDir({CLAUDE_CONFIG_DIR: '/cfg'}), path.join('/cfg', 'projects'));
  assert.strictEqual(T.projectsDir({}), path.join(os.homedir(), '.claude', 'projects'));
});

test('@report projectDir finds, ignores case on win32, and reports misses', () => {
  const cfg = tmp();
  fs.mkdirSync(path.join(cfg, 'projects', 'D--repo-bobbin'), {recursive: true});
  const env = {CLAUDE_CONFIG_DIR: cfg};
  const hit = T.projectDir('D:\\repo\\bobbin', {env, platform: 'linux'});
  assert.strictEqual(hit.dir, path.join(cfg, 'projects', 'D--repo-bobbin'));
  const lower = T.projectDir('d:\\repo\\bobbin', {env, platform: 'win32'});
  assert.strictEqual(lower.dir, path.join(cfg, 'projects', 'D--repo-bobbin'));
  const miss = T.projectDir('d:\\repo\\bobbin', {env, platform: 'linux'});
  assert.strictEqual(miss.dir, null);
  assert.strictEqual(miss.tried, path.join(cfg, 'projects', 'd--repo-bobbin'));
});

test('@report readTranscript counts a message id once, per model', () => {
  const d = tmp();
  const f = path.join(d, 's.jsonl');
  const u1 = {
    input_tokens: 5,
    output_tokens: 1,
    cache_read_input_tokens: 10,
    cache_creation: {ephemeral_5m_input_tokens: 2, ephemeral_1h_input_tokens: 3}
  };
  const u2 = {...u1, output_tokens: 7};
  jsonl(f, [
    asst('m1', 'claude-haiku-5-5', u1, null, '2026-01-01T00:00:01Z'),
    asst('m1', 'claude-haiku-5-5', u1, null, '2026-01-01T00:00:02Z'),
    asst('m1', 'claude-haiku-5-5', u2, null, '2026-01-01T00:00:03Z'),
    asst('m2', 'claude-sonnet-5-5', {input_tokens: 100, output_tokens: 50}, null, '2026-01-01T00:00:04Z'),
    asst('m3', '<synthetic>', {input_tokens: 999, output_tokens: 999}, null, '2026-01-01T00:00:05Z'),
    '{"type":"assistant","timestamp":"2026-01-01T0',
  ]);
  const r = T.readTranscript(f);
  assert.deepStrictEqual(Object.keys(r.usage).sort(), ['claude-haiku-5-5', 'claude-sonnet-5-5']);
  assert.deepStrictEqual(r.usage['claude-haiku-5-5'], {
    input: 5,
    output: 7,
    cacheWrite5m: 2,
    cacheWrite1h: 3,
    cacheRead: 10
  });
  assert.strictEqual(r.usage['claude-sonnet-5-5'].input, 100);
  assert.strictEqual(r.start, '2026-01-01T00:00:01Z');
  assert.strictEqual(r.end, '2026-01-01T00:00:05Z');
});

test('@report-context-size summarize counts calls and their context once per message id', () => {
  const d = tmp();
  const f = path.join(d, 's.jsonl');
  const use = (input, write, read) => ({
    input_tokens: input,
    output_tokens: 500,
    cache_creation_input_tokens: write,
    cache_read_input_tokens: read
  });
  jsonl(f, [
    asst('m1', 'claude-haiku-5-5', use(1000, 9000, 70000), null, '2026-01-01T00:00:01Z'),
    asst('m2', 'claude-haiku-5-5', use(1000, 4000, 80000), null, '2026-01-01T00:00:02Z'),
    asst('m2', 'claude-haiku-5-5', use(1000, 4000, 80000), null, '2026-01-01T00:00:03Z'),
    asst('m3', 'claude-sonnet-5-5', use(2000, 3000, 85000), null, '2026-01-01T00:00:04Z'),
    asst('m4', '<synthetic>', use(1, 1, 1), null, '2026-01-01T00:00:05Z'),
  ]);
  assert.deepStrictEqual(T.readTranscript(f).context, {calls: 3, min: 80000, sum: 255000});
});

const META = (model) => ({agentType: 'bobbin:bobbin-worker', model, toolUseId: 't', finished: true});
const brief = (id) => `# Story ${id}\n\nStory: mul\n\nretry notes:\nSTORY: <story-id>\n\nSTORY: ${id}\n`;

function conductor(dir, sid, lines) {
  jsonl(path.join(dir, `${sid}.jsonl`), lines);
}

test('@report findRuns matches the three command forms and not a longer name', () => {
  const d = tmp();
  conductor(d, 'a', [{
    type: 'queue-operation',
    operation: 'enqueue',
    timestamp: '2026-01-01T00:00:00Z',
    content: '/bobbin:run demo'
  }]);
  conductor(d, 'b', [user('<command-name>/bobbin:run</command-name>\n<command-args>demo</command-args>', '2026-01-01T00:00:01Z')]);
  conductor(d, 'c', [tool('t1', 'Skill', {skill: 'bobbin:conductor', args: 'demo 2'}, 'x1', '2026-01-01T00:00:02Z')]);
  conductor(d, 'e', [{type: 'queue-operation', timestamp: '2026-01-01T00:00:03Z', content: '/bobbin:run demo-two'}]);
  conductor(d, 'f', [tool('t1', 'Skill', {
    skill: 'bobbin:conductor',
    args: 'demo-two'
  }, 'x1', '2026-01-01T00:00:04Z')]);
  const runs = T.findRuns(d, 'demo');
  assert.deepStrictEqual(runs.map((r) => r.id), ['a', 'b', 'c']);
  assert.ok(runs.every((r) => r.subagentsMissing === true));
});

test('@drop-models-json findRuns finds the alias from the family name in the model ID', () => {
  const d = tmp();
  conductor(d, 's1', [{type: 'queue-operation', timestamp: '2026-01-01T00:00:00Z', content: '/bobbin:run demo'}]);
  const sub = path.join(d, 's1', 'subagents');
  const ids = ['claude-opus-5-6', 'us.anthropic.claude-sonnet-5-6', 'claude-mystery-9'];
  ids.forEach((id, i) => {
    jsonl(path.join(sub, `agent-${i}.jsonl`), [
      user(`# Story demo.s${i}\n`, `2026-01-01T00:0${i + 1}:00Z`),
      asst(`w${i}`, id, {input_tokens: 1, output_tokens: 1}, null, `2026-01-01T00:0${i + 1}:30Z`),
    ]);
    fs.writeFileSync(path.join(sub, `agent-${i}.meta.json`), JSON.stringify({
      agentType: 'bobbin:bobbin-worker',
      toolUseId: 't',
      finished: true
    }));
  });
  jsonl(path.join(sub, 'agent-9.jsonl'), [
    user('# Story demo.s9\n', '2026-01-01T00:09:00Z'),
    asst('w9', 'claude-opus-5-6', {input_tokens: 1, output_tokens: 1}, null, '2026-01-01T00:09:30Z'),
  ]);
  fs.writeFileSync(path.join(sub, 'agent-9.meta.json'), JSON.stringify(META('haiku')));
  const [run] = T.findRuns(d, 'demo');
  assert.deepStrictEqual(run.workers.map((w) => w.model), ['opus', 'sonnet', null, 'haiku']);
});

test('@report @gate-block-marker findRuns reads workers, story, result, model and gate blocks', () => {
  const d = tmp();
  conductor(d, 's1', [{type: 'queue-operation', timestamp: '2026-01-01T00:00:00Z', content: '/bobbin:run demo'}]);
  const sub = path.join(d, 's1', 'subagents');
  const gate = (n) => `Stop hook feedback: verify-gate (failed check ${n} of 3):\n[bobbin-gate-block agent=1 failure=${n}]`;
  jsonl(path.join(sub, 'agent-1.jsonl'), [
    user(brief('demo.mul'), '2026-01-01T00:01:00Z'),
    user(gate(1), '2026-01-01T00:01:10Z'),
    user(gate(2), '2026-01-01T00:01:20Z'),
    asst('w1', 'claude-haiku-5-5', {input_tokens: 3, output_tokens: 4}, [{
      type: 'text',
      text: 'ok\nSTORY: demo.mul\nRESULT: done\nREASON: fine'
    }], '2026-01-01T00:01:30Z'),
    asst('w1', 'claude-haiku-5-5', {input_tokens: 3, output_tokens: 4}, [{
      type: 'text',
      text: 'ok\nSTORY: demo.mul\nRESULT: done\nREASON: fine'
    }], '2026-01-01T00:01:31Z'),
  ]);
  fs.writeFileSync(path.join(sub, 'agent-1.meta.json'), JSON.stringify(META('haiku')));
  // no brief story line: story from the final message; no result block
  jsonl(path.join(sub, 'agent-2.jsonl'), [
    user('# Story demo.add\n\nStory: add\n', '2026-01-01T00:02:00Z'),
    asst('w2', 'claude-sonnet-5-5', {input_tokens: 1, output_tokens: 1}, [{
      type: 'text',
      text: 'STORY: demo.add\nRESULT: blocked\nREASON: x'
    }], '2026-01-01T00:02:30Z'),
  ]);
  fs.writeFileSync(path.join(sub, 'agent-2.meta.json'), JSON.stringify(META('sonnet')));
  jsonl(path.join(sub, 'agent-3.jsonl'), [
    user('# Story demo.sub\n', '2026-01-01T00:03:00Z'),
    asst('w3', 'claude-sonnet-5-5', {input_tokens: 1, output_tokens: 1}, [{
      type: 'text',
      text: 'ran out\nSTORY: demo.sub'
    }], '2026-01-01T00:03:30Z'),
  ]);
  fs.writeFileSync(path.join(sub, 'agent-3.meta.json'), JSON.stringify(META('opus')));
  // another agent type is ignored
  jsonl(path.join(sub, 'agent-4.jsonl'), [user('STORY: demo.zzz', '2026-01-01T00:04:00Z')]);
  fs.writeFileSync(path.join(sub, 'agent-4.meta.json'), JSON.stringify({agentType: 'Explore', model: 'haiku'}));

  const [run] = T.findRuns(d, 'demo');
  assert.strictEqual(run.subagentsMissing, false);
  assert.strictEqual(run.workers.length, 3);
  const [w1, w2, w3] = run.workers;
  assert.strictEqual(w1.story, 'demo.mul');
  assert.strictEqual(w1.result, 'done');
  assert.strictEqual(w1.model, 'haiku');
  assert.strictEqual(w1.gateBlocks, 2);
  assert.strictEqual(w1.usage['claude-haiku-5-5'].input, 3);
  assert.strictEqual(w2.story, 'demo.add');
  assert.strictEqual(w2.result, 'blocked');
  assert.strictEqual(w2.gateBlocks, 0);
  assert.strictEqual(w3.story, 'demo.sub');
  assert.strictEqual(w3.result, 'none');
});

test('@gate-block-marker findRuns counts a block in a SubagentHandback result', () => {
  const d = tmp();
  conductor(d, 's1', [{type: 'queue-operation', timestamp: '2026-01-01T00:00:00Z', content: '/bobbin:run demo'}]);
  const reason = 'verify-gate (failed check 1 of 3):\n[bobbin-gate-block agent=a279450f128861049 failure=1]\nstory step "test" failed (exit 1) for demo.a.';
  workerFile(d, 's1', 'agent-a279450f128861049', [
    user(brief('demo.a'), '2026-01-01T00:01:00Z'),
    {
      type: 'user',
      timestamp: '2026-01-01T00:01:10Z',
      message: {
        role: 'user',
        content: [{
          type: 'tool_result',
          tool_use_id: 'h1',
          content: [{type: 'text', text: JSON.stringify({success: false, message: `Stop hook feedback:\n${reason}`})}]
        }]
      }
    },
  ]);
  const [run] = T.findRuns(d, 'demo');
  assert.strictEqual(run.workers[0].gateBlocks, 1);
});

test('@report findRuns reads the result block from a SubagentHandback call', () => {
  const d = tmp();
  conductor(d, 's1', [{type: 'queue-operation', timestamp: '2026-01-01T00:00:00Z', content: '/bobbin:run demo'}]);
  const sub = path.join(d, 's1', 'subagents');
  const u = {input_tokens: 1, output_tokens: 1};
  const handback = (id, msg) => asst(id, 'claude-sonnet-5-5', u, [{
    type: 'tool_use',
    id: 'h' + id,
    name: 'SubagentHandback',
    input: {report: 'x', message: msg}
  }], '2026-01-01T00:01:30Z');
  jsonl(path.join(sub, 'agent-1.jsonl'), [
    user(brief('demo.x').replace('STORY: demo.x', ''), '2026-01-01T00:01:00Z'),
    handback('w1', 'done it\n\nSTORY: demo.mul\nRESULT: done\nREASON: ok'),
  ]);
  fs.writeFileSync(path.join(sub, 'agent-1.meta.json'), JSON.stringify(META('sonnet')));
  jsonl(path.join(sub, 'agent-2.jsonl'), [
    user('# Story demo.bad\n\nSTORY: <story-id>\n', '2026-01-01T00:02:00Z'),
    handback('w2', 'STORY: demo.bad\nRESULT: failed\nREASON: no'),
  ]);
  fs.writeFileSync(path.join(sub, 'agent-2.meta.json'), JSON.stringify(META('sonnet')));
  jsonl(path.join(sub, 'agent-3.jsonl'), [
    user('# Story demo.txt\n\nSTORY: <story-id>\n', '2026-01-01T00:03:00Z'),
    asst('w3', 'claude-sonnet-5-5', u, [{
      type: 'text',
      text: 'STORY: demo.txt\nRESULT: blocked\nREASON: x'
    }], '2026-01-01T00:03:30Z'),
  ]);
  fs.writeFileSync(path.join(sub, 'agent-3.meta.json'), JSON.stringify(META('sonnet')));
  const [run] = T.findRuns(d, 'demo');
  const [w1, w2, w3] = run.workers;
  assert.strictEqual(w1.story, 'demo.mul');
  assert.strictEqual(w1.result, 'done');
  assert.strictEqual(w2.story, 'demo.bad');
  assert.strictEqual(w2.result, 'failed');
  assert.strictEqual(w3.story, 'demo.txt');
  assert.strictEqual(w3.result, 'blocked');
});

test('@report findRuns collects questions, fix prepares, tier runs and tier results', () => {
  const d = tmp();
  const notice = (id, status, code) => user(`<task-notification><tool-use-id>${id}</tool-use-id><status>${status}</status><summary>Background command exited with exit code ${code}</summary></task-notification>`, '2026-01-01T00:00:09Z');
  const result = (id, text) => ({
    type: 'user',
    timestamp: '2026-01-01T00:00:10Z',
    message: {role: 'user', content: [{type: 'tool_result', tool_use_id: id, content: text}]}
  });
  conductor(d, 's1', [
    {type: 'queue-operation', timestamp: '2026-01-01T00:00:00Z', content: '/bobbin:run demo'},
    tool('q1', 'AskUserQuestion', {questions: []}, 'a1', '2026-01-01T00:00:01Z'),
    tool('q2', 'AskUserQuestion', {questions: []}, 'a2', '2026-01-01T00:00:02Z'),
    tool('p1', 'Bash', {command: 'node plugin/scripts/epic.js prepare demo.fix-1'}, 'a3', '2026-01-01T00:00:03Z'),
    tool('p2', 'Bash', {command: 'node plugin/scripts/epic.js prepare demo.fix-2'}, 'a4', '2026-01-01T00:00:03Z'),
    tool('p3', 'Bash', {command: 'node plugin/scripts/epic.js prepare demo.mul'}, 'a5', '2026-01-01T00:00:03Z'),
    tool('t1', 'Bash', {
      command: 'node plugin/scripts/tier.js full',
      run_in_background: true
    }, 'a6', '2026-01-01T00:00:04Z'),
    result('t1', 'Command running in background with ID: abc'),
    notice('t1', 'failed', 1),
    tool('t2', 'Bash', {command: 'node plugin/scripts/tier.js component demo.mul'}, 'a7', '2026-01-01T00:00:05Z'),
    result('t2', '{"tier":"component","story":"demo.mul","steps":[],"flaky":["unit"]}\nother line'),
  ]);
  const [run] = T.findRuns(d, 'demo');
  assert.strictEqual(run.questions, 2);
  assert.deepStrictEqual(run.fixPrepares, ['demo.fix-1', 'demo.fix-2']);
  assert.deepStrictEqual(run.tierRuns, [
    {form: 'full', story: null, exitCode: 1},
    {form: 'component', story: 'demo.mul', exitCode: 0},
  ]);
  assert.deepStrictEqual(run.tierResults, [{tier: 'component', story: 'demo.mul', flaky: ['unit']}]);
});

const landing = (over = {}) => JSON.stringify({
  landing: true, story: 'demo.a', change: 'demo', ok: true, stage: null, merged: true, ms: 84210,
  component: {tier: 'component', story: 'demo.a', steps: [], flaky: ['test'], ms: 2000},
  full: {tier: 'full', story: null, ok: true, steps: [], flaky: [], ms: 80000},
  ...over,
});
const LAND = 'node "D:/some repo/plugin/scripts/tier.js" land demo.a --change demo --message "feat: full component run"';

test('@epic-land findRuns records a land call with its story', () => {
  const d = tmp();
  conductor(d, 's1', [
    {type: 'queue-operation', timestamp: '2026-01-01T00:00:00Z', content: '/bobbin:run demo'},
    tool('l1', 'Bash', {command: LAND, run_in_background: true}, 'm1', '2026-01-01T00:00:01Z'),
    tool('l2', 'Bash', {command: 'node tier.js land "demo.b" --change demo --message x'}, 'm2', '2026-01-01T00:00:02Z'),
  ]);
  const [run] = T.findRuns(d, 'demo');
  assert.deepStrictEqual(run.tierRuns, [
    {form: 'land', story: 'demo.a', exitCode: null},
    {form: 'land', story: 'demo.b', exitCode: null},
  ]);
});

test('@epic-land a land result adds its tier results and their times', () => {
  const d = tmp();
  conductor(d, 's1', [
    RUN(at(0)),
    tool('l1', 'Bash', {command: LAND, run_in_background: true}, 'm1', at(1)),
    result('l1', at(1, 1), 'running in background'),
    endTurn(at(1, 2)),
    note('l1', at(2, 30)),
    tool('r1', 'Read', {file_path: 'out'}, 'm2', at(2, 31)),
    result('r1', at(2, 32), `${landing()}\n`),
    // the same output read twice, and a landing of another change
    result('r2', at(2, 33), landing()),
    result('r3', at(2, 34), landing({change: 'other', story: 'other.a'})),
  ]);
  const [run] = T.findRuns(d, 'demo');
  assert.deepStrictEqual(run.tierResults, [
    {tier: 'component', story: 'demo.a', flaky: ['test']},
    {tier: 'full', story: 'demo.a', flaky: []},
  ]);
  assert.deepStrictEqual(run.split.component, {runs: 1, ms: 2000, longestMs: 2000});
  assert.deepStrictEqual(run.split.full, {runs: 1, ms: 80000, longestMs: 80000});
  assert.strictEqual(run.split.checkingMs, 90 * 1000);
  assert.ok(!('landedChecks' in run));
});

// --- time (@report.time) ----------------------------------------------------------------------

const T0 = Date.parse('2026-01-01T10:00:00Z');
const at = (min, sec = 0) => new Date(T0 + (min * 60 + sec) * 1000).toISOString();
const human = (text, ts) => ({...user(text, ts), origin: {kind: 'human'}});
const endTurn = (ts) => ({
  type: 'assistant',
  timestamp: ts,
  message: {id: `e${ts}`, role: 'assistant', stop_reason: 'end_turn', content: [{type: 'text', text: 'done'}]}
});
const result = (id, ts, text = 'ok') => ({
  type: 'user',
  timestamp: ts,
  message: {role: 'user', content: [{type: 'tool_result', tool_use_id: id, content: text}]}
});
const note = (id, ts) => ({
  type: 'user',
  timestamp: ts,
  origin: {kind: 'task-notification'},
  message: {
    role: 'user',
    content: `<task-notification><tool-use-id>${id}</tool-use-id><status>completed</status></task-notification>`
  }
});
const RUN = (ts) => human('<command-name>/bobbin:run</command-name>\n<command-args>demo</command-args>', ts);

function workerFile(d, sid, name, lines) {
  const sub = path.join(d, sid, 'subagents');
  jsonl(path.join(sub, `${name}.jsonl`), lines);
  fs.writeFileSync(path.join(sub, `${name}.meta.json`), JSON.stringify(META('haiku')));
}

test('@report a worker starts at its brief, not at copied answers before it', () => {
  const d = tmp();
  conductor(d, 's1', [RUN(at(0))]);
  workerFile(d, 's1', 'agent-1', [
    {type: 'attachment', timestamp: at(1), attachment: {type: 'queued_command', prompt: 'Commit and build'}},
    {type: 'attachment', timestamp: at(2), attachment: {type: 'queued_command', prompt: 'Add a story'}},
    user(brief('demo.a'), at(4, 21)),
    asst('w1', 'claude-haiku-5-5', {input_tokens: 1, output_tokens: 1}, [{
      type: 'text',
      text: 'STORY: demo.a\nRESULT: done'
    }], at(4, 42)),
  ]);
  const [run] = T.findRuns(d, 'demo');
  assert.strictEqual(run.workers[0].start, at(4, 21));
  assert.strictEqual(Date.parse(run.workers[0].end) - Date.parse(run.workers[0].start), 21000);
});

test('@report the run starts at the prompt, not at planning 9 minutes before', () => {
  const d = tmp();
  conductor(d, 's1', [
    human('/openspec-propose demo', at(0)),
    endTurn(at(8)),
    RUN(at(9)),
    tool('c1', 'Bash', {command: 'node epic.js start demo'}, 'm1', at(9, 10)),
    result('c1', at(9, 20)),
  ]);
  const [run] = T.findRuns(d, 'demo');
  assert.strictEqual(run.runStart, at(9));
  assert.strictEqual(run.runEnd, at(9, 20));
  assert.strictEqual(run.start, at(0));
});

test('@report calls after the last epic.js or tier.js call do not move the run end', () => {
  const d = tmp();
  const lines = [
    RUN(at(0)),
    tool('c1', 'Bash', {command: 'node epic.js start demo'}, 'm1', at(0, 5)),
    result('c1', at(0, 10)),
    tool('c2', 'Bash', {command: 'node tier.js full demo', run_in_background: true}, 'm2', at(1)),
    result('c2', at(1, 1), 'running in background'),
    note('c2', at(3)),
    endTurn(at(3, 5)),
    human('now write the report', at(20)),
    tool('c3', 'Bash', {command: 'node report.js demo'}, 'm3', at(20, 5)),
    result('c3', at(20, 8)),
    tool('c4', 'Bash', {command: 'node -e "1"'}, 'm4', at(25)),
    result('c4', at(25, 1)),
  ];
  conductor(d, 's1', lines);
  const [a] = T.findRuns(d, 'demo');
  assert.strictEqual(a.runStart, at(0));
  assert.strictEqual(a.runEnd, at(3));
  const [b] = T.findRuns(d, 'demo');
  assert.strictEqual(b.runEnd, a.runEnd);
  assert.strictEqual(b.waitMs, a.waitMs);
});

test('@report a question answered after 2 minutes is a 2-minute wait, and 0 while a worker ran', () => {
  const d = tmp();
  conductor(d, 's1', [
    RUN(at(0)),
    tool('c1', 'Bash', {command: 'node epic.js start demo'}, 'm1', at(0, 5)),
    result('c1', at(0, 10)),
    tool('q1', 'AskUserQuestion', {questions: []}, 'm2', at(1)),
    result('q1', at(3)),
    tool('c2', 'Bash', {command: 'node epic.js merge demo.a --change demo'}, 'm3', at(3, 5)),
    result('c2', at(3, 10)),
  ]);
  const [run] = T.findRuns(d, 'demo');
  assert.strictEqual(run.waitMs, 2 * 60 * 1000);

  const d2 = tmp();
  conductor(d2, 's1', [
    RUN(at(0)),
    tool('q1', 'AskUserQuestion', {questions: []}, 'm2', at(1)),
    result('q1', at(3)),
    tool('c2', 'Bash', {command: 'node epic.js merge demo.a --change demo'}, 'm3', at(3, 5)),
    result('c2', at(3, 10)),
  ]);
  workerFile(d2, 's1', 'agent-1', [
    user(brief('demo.a'), at(0, 30)),
    asst('w1', 'claude-haiku-5-5', {input_tokens: 1, output_tokens: 1}, [{
      type: 'text',
      text: 'STORY: demo.a\nRESULT: done'
    }], at(3, 30)),
  ]);
  const [run2] = T.findRuns(d2, 'demo');
  assert.strictEqual(run2.waitMs, 0);
});

test('@report a question asked in a turn set off by a notification is a wait when nothing runs', () => {
  const d = tmp();
  conductor(d, 's1', [
    RUN(at(0)),
    tool('c1', 'Bash', {command: 'node tier.js full demo', run_in_background: true}, 'm1', at(0, 30)),
    result('c1', at(0, 31), 'running in background'),
    endTurn(at(1)),
    note('c1', at(1, 30)),
    tool('q1', 'AskUserQuestion', {questions: []}, 'm2', at(2)),
    result('q1', at(4)),
    tool('c2', 'Bash', {command: 'node epic.js ready demo'}, 'm3', at(4, 5)),
    result('c2', at(4, 10)),
    endTurn(at(4, 20)),
  ]);
  const [run] = T.findRuns(d, 'demo');
  assert.strictEqual(run.waitMs, 2 * 60 * 1000);
});

test('@report an end_turn followed 4 minutes later by a human prompt is a 4-minute wait, less with a tier task pending', () => {
  const d = tmp();
  conductor(d, 's1', [
    RUN(at(0)),
    tool('c1', 'Bash', {command: 'node epic.js start demo'}, 'm1', at(0, 5)),
    result('c1', at(0, 10)),
    endTurn(at(1)),
    human('go on', at(5)),
    tool('c2', 'Bash', {command: 'node epic.js ready demo'}, 'm2', at(5, 5)),
    result('c2', at(5, 10)),
  ]);
  const [run] = T.findRuns(d, 'demo');
  assert.strictEqual(run.waitMs, 4 * 60 * 1000);

  const d2 = tmp();
  conductor(d2, 's1', [
    RUN(at(0)),
    tool('c1', 'Bash', {command: 'node tier.js full demo', run_in_background: true}, 'm1', at(0, 30)),
    result('c1', at(0, 31), 'running in background'),
    endTurn(at(1)),
    note('c1', at(3)),
    human('go on', at(5)),
    tool('c2', 'Bash', {command: 'node epic.js ready demo'}, 'm2', at(5, 5)),
    result('c2', at(5, 10)),
  ]);
  const [run2] = T.findRuns(d2, 'demo');
  assert.strictEqual(run2.waitMs, 2 * 60 * 1000);
});

test('@report active time splits into workers building, checks only and conductor alone', () => {
  const d = tmp();
  conductor(d, 's1', [
    RUN(at(0)),
    tool('c1', 'Bash', {command: 'node epic.js prepare demo.a --change demo'}, 'm1', at(0, 5)),
    result('c1', at(0, 10)),
    tool('c2', 'Bash', {
      command: 'node tier.js component demo.a --change demo',
      run_in_background: true
    }, 'm2', at(4)),
    result('c2', at(4, 1), 'running in background'),
    endTurn(at(4, 2)),
    note('c2', at(7)),
    tool('c3', 'Bash', {command: 'node tier.js full demo'}, 'm3', at(8)),
    result('c3', at(10)),
    tool('q1', 'AskUserQuestion', {questions: []}, 'm4', at(10)),
    result('q1', at(12)),
    tool('c4', 'Bash', {command: 'node epic.js merge demo.a --change demo'}, 'm5', at(12, 30)),
    result('c4', at(13)),
  ]);
  workerFile(d, 's1', 'agent-1', [
    user(brief('demo.a'), at(1)),
    asst('w1', 'claude-haiku-5-5', {input_tokens: 1, output_tokens: 1}, [{
      type: 'text',
      text: 'STORY: demo.a\nRESULT: done'
    }], at(5)),
  ]);
  const [run] = T.findRuns(d, 'demo');
  const MIN = 60 * 1000;
  assert.strictEqual(run.waitMs, 2 * MIN);
  assert.strictEqual(run.split.buildingMs, 4 * MIN);
  assert.strictEqual(run.split.checkingMs, 4 * MIN);
  assert.strictEqual(run.split.conductorMs, 3 * MIN);
  assert.deepStrictEqual(run.split.component, {runs: 1, ms: 3 * MIN, longestMs: 3 * MIN});
  assert.deepStrictEqual(run.split.full, {runs: 1, ms: 2 * MIN, longestMs: 2 * MIN});
});

test('@report tier.js calls with a quoted script path are counted and timed', () => {
  for (const q of ['"', "'"]) {
    const script = `node ${q}D:/some repo/plugin/scripts/tier.js${q}`;
    const d = tmp();
    conductor(d, 's1', [
      RUN(at(0)),
      tool('c1', 'Bash', {
        command: `${script} component demo.a --change demo`,
        run_in_background: true
      }, 'm1', at(1)),
      result('c1', at(1, 1), 'running in background'),
      endTurn(at(1, 2)),
      note('c1', at(3)),
      tool('c2', 'Bash', {command: `${script} full demo`}, 'm2', at(4)),
      result('c2', at(5)),
    ]);
    const [run] = T.findRuns(d, 'demo');
    const MIN = 60 * 1000;
    assert.deepStrictEqual(run.tierRuns.map(({form, story}) => ({form, story})), [
      {form: 'component', story: 'demo.a'},
      {form: 'full', story: null},
    ]);
    assert.deepStrictEqual(run.split.component, {runs: 1, ms: 2 * MIN, longestMs: 2 * MIN});
    assert.deepStrictEqual(run.split.full, {runs: 1, ms: MIN, longestMs: MIN});
    assert.strictEqual(run.split.checkingMs, 3 * MIN);
  }
});

const toolResult = (id, content, isError) => ({
  type: 'user',
  timestamp: '2026-01-01T00:00:10Z',
  message: {
    role: 'user',
    content: [{type: 'tool_result', tool_use_id: id, content, ...(isError ? {is_error: true} : {})}]
  }
});
const call = (mid, input, blocksOfCall) => asst(mid, 'claude-haiku-5-5', {
  input_tokens: input, cache_creation_input_tokens: 20, cache_read_input_tokens: 300, output_tokens: 1
}, blocksOfCall);
const use = (id, name, input) => ({type: 'tool_use', id, name, input});

test('@report-worker-effort a record holds its tool results once per call ID', () => {
  const d = tmp();
  const read = use('t1', 'Read', {file_path: '/repo/a.js'});
  const lines = [
    RUN(at(0)),
    call('m1', 1, [read]),
    call('m1', 1, [read]),
    toolResult('t1', 'abcde'),
    call('m1', 1, [use('t2', 'Bash', {command: 'cd app && npm test -- --token abc'})]),
    toolResult('t2', [{type: 'text', text: 'fail'}], true),
    toolResult('t1', 'abcde'),
    call('m2', 2, [
      use('t3', 'Grep', {pattern: 'x'}),
      use('t4', 'Glob', {pattern: '*'}),
      use('t5', 'Edit', {file_path: '/repo/b.js'}),
      use('t6', 'Write', {file_path: '/repo/c.js'}),
      use('t7', 'Agent', {}),
      use('t8', 'AskUserQuestion', {}),
      use('t9', 'PowerShell', {command: 'node "/x/bobbin/scripts/tier.js" full'}),
      use('t10', 'Skill', {}),
    ]),
    ...[3, 4, 5, 6, 7, 8, 9, 10].map((n) => toolResult(`t${n}`, 'ok')),
    toolResult('unknown', 'no call'),
  ];
  conductor(d, 's1', lines);
  workerFile(d, 's1', 'agent-1', [user(brief('demo.a'), at(1)), ...lines.slice(1)]);
  const [run] = T.findRuns(d, 'demo');
  for (const record of [run, run.workers[0]]) {
    assert.deepStrictEqual(record.contexts, [321, 322]);
    assert.deepStrictEqual(record.resets, []);
    assert.deepStrictEqual(record.results.slice(0, 2), [
      {tool: 'read', path: '/repo/a.js', chars: 5, at: 1, failed: false},
      {tool: 'shell: npm', path: null, chars: 4, at: 1, failed: true},
    ]);
    assert.deepStrictEqual(record.results.slice(2).map((r) => [r.tool, r.at]), [
      ['search', 2], ['search', 2], ['edit', 2], ['write', 2], ['start worker', 2], ['question', 2],
      ['Bobbin scripts', 2], ['Skill', 2],
    ]);
  }
});

test('@report-worker-effort a compact boundary is a reset', () => {
  const d = tmp();
  const f = path.join(d, 's.jsonl');
  jsonl(f, [
    call('m1', 1, [use('t1', 'Read', {file_path: '/repo/a.js'})]),
    toolResult('t1', 'abc'),
    call('m2', 1),
    {type: 'system', subtype: 'compact_boundary', timestamp: at(1)},
    {type: 'system', subtype: 'other', timestamp: at(1)},
    call('m3', 1),
  ]);
  const r = T.readTranscript(f);
  assert.deepStrictEqual(r.resets, [2]);
  assert.strictEqual(r.contexts.length, 3);
});

test('@report-worker-effort findAllRuns finds the workers of every change', () => {
  const d = tmp();
  conductor(d, 's1', [RUN(at(0))]);
  workerFile(d, 's1', 'agent-1', [user(brief('demo.a'), at(1))]);
  conductor(d, 's2', [human('no run command here', at(2))]);
  // No story in the brief: the final message names it.
  workerFile(d, 's2', 'agent-1', [
    user('# Story\n\nSTORY: <story-id>\n', at(3)),
    asst('w1', 'claude-haiku-5-5', {input_tokens: 1, output_tokens: 1}, [{
      type: 'text', text: 'STORY: other.b\nRESULT: done'
    }], at(4)),
  ]);
  conductor(d, 's3', [RUN(at(5))]);
  conductor(d, 's4', [RUN(at(6))]);
  workerFile(d, 's4', 'agent-1', [user(brief('demo.z'), at(7))]);
  fs.writeFileSync(path.join(d, 's4', 'subagents', 'agent-1.meta.json'), JSON.stringify({agentType: 'Explore'}));

  const runs = T.findAllRuns(d);
  assert.deepStrictEqual(runs.map((r) => r.id), ['s1', 's2']);
  assert.deepStrictEqual(runs.map((r) => r.workers.map((w) => w.story)), [['demo.a'], ['other.b']]);
  assert.ok(Array.isArray(runs[0].contexts));
  assert.deepStrictEqual(T.findAllRuns(path.join(d, 'none')), []);
});

test('a single story without a key is linked by its brief and counts as building', () => {
  const d = tmp();
  conductor(d, 's1', [
    RUN(at(0)),
    tool('c1', 'Bash', {command: 'node epic.js discard demo --change demo'}, 'm1', at(5)),
    result('c1', at(6)),
  ]);
  const sub = path.join(d, 's1', 'subagents');
  // No result block: only the instructions name the story.
  jsonl(path.join(sub, 'agent-1.jsonl'), [
    user(brief('demo'), at(1)),
    asst('w1', 'claude-sonnet-5-5', {input_tokens: 1, output_tokens: 1}, [{type: 'text', text: 'ran out'}], at(4)),
  ]);
  fs.writeFileSync(path.join(sub, 'agent-1.meta.json'), JSON.stringify(META('sonnet')));
  const [run] = T.findRuns(d, 'demo');
  assert.strictEqual(run.workers[0].story, 'demo');
  assert.strictEqual(run.split.buildingMs, 3 * 60 * 1000);
});
