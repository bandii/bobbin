'use strict';
// /bobbin:report of OpenCode, run from a staged package against a fake session API and a temporary
// repository. The fixture sessions have the message forms of OpenCode 2.6.7.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {execFileSync} = require('child_process');
const {stage} = require('./helpers/stage.js');

const WORKER = 'bobbin:bobbin-worker';

let dir;
let register;
let registerReport;
let readRuns;
test.before(() => {
  dir = stage();
  ({register} = require(path.join(dir, 'lib', 'registry.js')));
  ({registerReport, readRuns} = require(path.join(dir, 'lib', 'session-report.js')));
});
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));

const git = (cwd, ...args) => execFileSync('git', args, {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});

const CONFIG = `
components:
  app:
    paths: ["**"]
    tests: ["**/*.test.js"]
    story:
      - { name: check, cmd: ["node", "check.js"] }
opencode:
  models: { sonnet: "acme/medium", opus: "acme/large#high" }
`;

const TASKS = `## 1. Upload
Story: upload
Paths: src/**
Acceptance: it uploads.

- [x] 1.1 Upload it.

## 2. Export
Story: export
Paths: out/**
Acceptance: it exports.

- [ ] 2.1 Export it.
`;

function repository(t) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-report-'));
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  git(repo, 'init', '-q');
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), CONFIG);
  fs.mkdirSync(path.join(repo, 'openspec', 'changes', 'demo'), {recursive: true});
  fs.writeFileSync(path.join(repo, 'openspec', 'changes', 'demo', 'tasks.md'), TASKS);
  git(repo, 'add', '.');
  git(repo, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'init');
  return fs.realpathSync.native(repo);
}

// Minutes after 10:00.
const at = (minute) => Date.parse('2026-12-20T10:00:00.000Z') + minute * 60000;
const user = (minute, text) => ({type: 'user', text, time: {created: at(minute)}});
const notice = (minute, metadata, text = '<background-result>') =>
  ({type: 'synthetic', text, metadata, time: {created: at(minute)}});
const tokens = (input, output, reasoning, write, read) => ({input, output, reasoning, cache: {write, read}});
const assistant = (minute, content, {model = 'medium', variant, finish = 'tool-calls', used} = {}) => ({
  type: 'assistant',
  agent: 'build',
  model: {providerID: 'acme', id: model, ...(variant ? {variant} : {})},
  content,
  finish,
  ...(used ? {tokens: used} : {}),
  time: {created: at(minute), completed: at(minute)},
});
const text = (value) => ({type: 'text', text: value});
const tool = (name, input, {from, to, output = '', metadata, status = 'completed', id = `call_${name}_${from}`}) => ({
  type: 'tool',
  id,
  name,
  state: {status, input, content: [text(output)], metadata},
  time: {created: at(from), completed: at(to)},
});

const session = (directory, id, extra = {}) => ({id, agent: 'build', location: {directory}, time: {}, ...extra});

// A worker session: the brief, optionally one gate block, and the result block. `blocked` is the ID
// of the session, which the marker of the block carries.
function attempt(story, {from, to, model, variant, used, role, result = 'done', blocked = null}) {
  const block = `STORY: ${story}\nRESULT: ${result}\nREASON: said so`;
  return [
    user(from, `Story ${story}\nSTORY: ${story}\nRESULT: done | blocked | failed${role ? `\nMODEL_ROLE: ${role}` : ''}`),
    ...(blocked ? [assistant(from + 1, [text(block)], {model, variant}),
      user(from + 1, `verify-gate (failed check 1 of 3):\n[bobbin-gate-block agent=${blocked} failure=1]\nred`)] : []),
    assistant(to, [text(block)], {model, variant, used, finish: 'stop'}),
  ];
}

// The fixture run: two attempts at demo.upload, one background landing, one question and one wait.
function fixture(repo, {command = 'run'} = {}) {
  const prompt = fs.readFileSync(path.join(dir, 'commands', `${command}.md`), 'utf8')
    .replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '').replace('$ARGUMENTS', 'demo').trim();
  const landing = JSON.stringify({
    ok: true,
    landing: true,
    change: 'demo',
    story: 'demo.upload',
    component: {ok: true, ms: 120000, flaky: ['x']},
    full: {ok: true, ms: 60000, flaky: []},
  });
  const sessions = [
    session(repo, 'ses_conductor'),
    session(repo, 'ses_first', {agent: WORKER, parentID: 'ses_conductor'}),
    session(repo, 'ses_second', {agent: WORKER, parentID: 'ses_conductor'}),
    session(repo, 'ses_other'),
    session(path.join(os.tmpdir(), 'elsewhere'), 'ses_elsewhere'),
  ];
  const messages = {
    ses_conductor: [
      user(0, prompt),
      assistant(1, [
        tool('skill', {id: 'bobbin:conductor'}, {from: 1, to: 1}),
        tool('shell', {command: 'node "/pkg/generated/scripts/epic.js" start demo'}, {
          from: 1,
          to: 2,
          metadata: {exit: 0}
        }),
      ], {used: tokens(1000, 10, 5, 200, 0)}),
      assistant(2, [text('working')], {finish: 'stop'}),
      notice(6, {source: 'subagent'}),
      assistant(7, [text('starting the second attempt')], {finish: 'stop'}),
      notice(11, {source: 'subagent'}),
      assistant(13, [tool('shell', {
          command: 'node "/pkg/generated/scripts/tier.js" land demo.upload --change demo',
          background: true
        },
        {from: 13, to: 13, metadata: {status: 'running', shellID: 'sh_1'}})], {used: tokens(100, 1, 0, 0, 1200)}),
      notice(17, {
        source: 'shell',
        shellID: 'sh_1',
        state: 'completed',
        exit: 0
      }, `<background-result kind="shell">\n${landing}\n</background-result>`),
      assistant(18, [tool('question', {questions: []}, {from: 18, to: 22})]),
      assistant(23, [text('waiting for your commit')], {finish: 'stop'}),
      user(33, 'done'),
      assistant(34, [tool('shell', {command: 'node "/pkg/generated/scripts/tier.js" full demo'},
        {from: 34, to: 36, metadata: {exit: 1}})], {finish: 'stop'}),
    ],
    ses_first: attempt('demo.upload', {
      from: 2,
      to: 6,
      model: 'medium',
      result: 'failed',
      used: tokens(50, 5, 2, 7, 3)
    }),
    ses_second: attempt('demo.upload', {
      from: 7,
      to: 11,
      model: 'large',
      variant: 'high',
      blocked: 'ses_second',
      used: tokens(60, 6, 3, 8, 4)
    }),
    ses_other: [user(0, 'Explain /bobbin:run demo to me')],
    ses_elsewhere: [user(0, '/bobbin:run demo')],
  };
  return {sessions, messages};
}

// The session API of the plugin host: list answers {data, cursor}, get and context answer the data.
function fakeHost(repo, {sessions = [], messages = {}} = {}, {pageSize = 2} = {}) {
  const host = {commands: new Map(), prompts: [], sent: [], listed: [], read: []};
  const none = async () => {
  };
  host.ctx = {
    location: {directory: repo},
    command: {transform: async (run) => run({add: (c) => host.commands.set(c.name, c)})},
    skill: {transform: none},
    agent: {transform: none},
    session: {
      prompt: async (input) => host.prompts.push(input),
      synthetic: async (input) => host.sent.push(input),
      get: async () => session(repo, 'ses_report'),
      list: async (input) => {
        host.listed.push(input);
        const from = Number(input.cursor ?? 0);
        const data = sessions.slice(from, from + pageSize);
        return {data, cursor: data.length ? {next: String(from + data.length)} : {}};
      },
      context: async ({sessionID}) => {
        host.read.push(sessionID);
        return messages[sessionID] ?? [];
      },
    },
  };
  return host;
}

async function reportTool(host) {
  const tools = new Map();
  host.ctx.tool = {transform: async (add) => add({add: (tool) => tools.set(`${tool.options.namespace}.${tool.name}`, tool)})};
  await registerReport(host.ctx);
  return tools.get('bobbin.host.report');
}

// The answer of the tool, as {text}.
async function run(host, args) {
  const [change, option] = args.trim().split(' ');
  const tool = await reportTool(host);
  return {text: (await tool.execute({change, save: option === '--save'})).content};
}

test('@add-opencode-support the report pages through the sessions and links attempts to their story', async (t) => {
  const repo = repository(t);
  const host = fakeHost(repo, fixture(repo));
  const sent = await run(host, ' demo ');

  assert.equal(host.listed.length, 4);
  assert.ok(!host.read.includes('ses_elsewhere'), 'a session of another folder is not read');
  assert.match(sent.text, /\| demo\.upload \| done \| 2 \| acme\/medium, acme\/large#high \| yes \| 1 \| 1 \| 9m 0s \|/);
  assert.match(sent.text, /\| Questions \| 1 \|/);
  assert.match(sent.text, /\| Sessions \| 1 \|/);
  assert.match(sent.text, /\| Red-epic episodes \| 1 \|/);
  assert.ok(sent.text.includes('| Source | Model | Input | Output | Reasoning | Cache write | Cache read |'));
  assert.match(sent.text, /\| conductor \| acme\/medium \| 1,100 \| 11 \| 5 \| 200 \| 1,200 \|/);
  assert.match(sent.text, /\| demo\.upload \| acme\/large \| 60 \| 6 \| 3 \| 8 \| 4 \|/);
  assert.ok(!/Cache write (5m|1h)/.test(sent.text));
});

test('@gate-block-marker the last block of a used-up budget counts', async (t) => {
  const repo = repository(t);
  const line = (failure) => `[bobbin-gate-block agent=ses_worker failure=${failure}]`;
  const messages = {
    ses_conductor: [user(0, '/bobbin:run demo')],
    ses_worker: [
      user(1, 'STORY: demo.upload'),
      user(2, `verify-gate (failed check 1 of 3):\n${line(1)}\nred`),
      user(3, `verify-gate failed and blocks to be safe: no messages\n${line(2)}\nFinish again with the same result block.`),
      user(4, `verify-gate: the failed-verification budget (3) is used up.\n${line(3)}\nLast failing check:\nred`),
      assistant(5, [text('STORY: demo.upload\nRESULT: failed\nREASON: red')], {finish: 'stop'}),
    ],
  };
  const sessions = [session(repo, 'ses_conductor'), session(repo, 'ses_worker', {
    agent: WORKER,
    parentID: 'ses_conductor'
  })];
  const found = await readRuns(fakeHost(repo, {sessions, messages}).ctx, repo.replace(/\\/g, '/'), 'demo', {root: dir});
  assert.equal(found.sessions[0].workers[0].gateBlocks, 3);
});

test('@add-opencode-support the time of a run is split into workers, checks, conductor and waits', async (t) => {
  const repo = repository(t);
  const sent = await run(fakeHost(repo, fixture(repo)), 'demo');

  // 36 minutes: a question of 4 and a wait for the human of 10.
  assert.match(sent.text, /\| Wall-clock time \| 36m 0s \|/);
  assert.match(sent.text, /\| Waiting for the human \| 14m 0s \|/);
  assert.match(sent.text, /\| Active time \| 22m 0s \|/);
  assert.match(sent.text, /\| - workers building \| 8m 0s \|/);
  assert.match(sent.text, /\| - checks only \(no worker running\) \| 6m 0s \|/);
  assert.match(sent.text, /\| - conductor alone \| 8m 0s \|/);
  assert.match(sent.text, /\| Story checks \(component\) \| 2m 0s in 1 run, longest 2m 0s \|/);
  assert.match(sent.text, /\| Full-suite checks \| 3m 0s in 2 runs, longest 2m 0s \|/);
});

test('@add-opencode-support a /bobbin:go session and a typed command count as runs of the change', async (t) => {
  const repo = repository(t);
  const go = fixture(repo, {command: 'go'});
  // Without the start call, the go prompt and the loaded conductor show the run.
  go.messages.ses_conductor[1].content.pop();
  const found = await readRuns(fakeHost(repo, go).ctx, repo.replace(/\\/g, '/'), 'demo', {root: dir});
  assert.deepEqual(found.sessions.map((s) => s.id), ['ses_conductor']);

  const typed = {
    sessions: [session(repo, 'ses_typed')],
    messages: {ses_typed: [user(0, '/bobbin:run demo sequential')]}
  };
  const other = await readRuns(fakeHost(repo, typed).ctx, repo.replace(/\\/g, '/'), 'demo', {root: dir});
  assert.deepEqual(other.sessions.map((s) => s.id), ['ses_typed']);
});

test('@add-opencode-support the command asks the model for the tool, so every client shows the answer', async (t) => {
  const host = fakeHost(repository(t));
  await register(host.ctx);
  await host.commands.get('bobbin:report').execute({
    sessionID: 'ses_report',
    prompt: {text: 'demo --save'},
    delivery: 'queue'
  });
  assert.equal(host.prompts.length, 1);
  assert.match(host.prompts[0].text, /`demo --save`[\s\S]*`bobbin_host_report`/);
  assert.deepEqual(host.sent, []);
});

test('@add-opencode-support a run whose sessions are gone shows missing and the state of tasks.md', async (t) => {
  const repo = repository(t);
  const sent = await run(fakeHost(repo), 'demo');
  assert.match(sent.text, /\| demo\.upload \| done \| missing \| missing \| missing \| missing \| missing \| missing \|/);
  assert.match(sent.text, /\| demo\.export \| to do \|/);
  assert.ok(sent.text.includes('No conductor session was found.'));
  assert.ok(sent.text.includes('OpenCode still returns'));
  assert.ok(!sent.text.includes('Claude Code'));
});

test('@add-opencode-support missing worker sessions leave the done story listed as without data', async (t) => {
  const repo = repository(t);
  const {sessions, messages} = fixture(repo);
  const sent = await run(fakeHost(repo, {sessions: [sessions[0]], messages}), 'demo');
  assert.match(sent.text, /\| demo\.upload \| done \| 0 \|/);
  assert.match(sent.text, /Done stories without a worker transcript: demo\.upload\./);
});

test('@add-opencode-support the context tip names no Claude Code command', async (t) => {
  const repo = repository(t);
  const messages = {ses_big: [user(0, '/bobbin:run demo'), assistant(1, [], {used: tokens(60000, 1, 0, 0, 0)})]};
  const sent = await run(fakeHost(repo, {sessions: [session(repo, 'ses_big')], messages}), 'demo');
  assert.ok(sent.text.includes('in your OpenCode configuration'));
  assert.ok(!sent.text.includes('`/plugin`'));
});

test('@add-opencode-support --save writes the file in the form of the Claude report script', async (t) => {
  const repo = repository(t);
  const file = path.join(repo, 'openspec', 'changes', 'demo', 'bobbin-report.md');
  // The Claude script on the same repository, with an empty folder of transcripts.
  const claude = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-claude-'));
  t.after(() => fs.rmSync(claude, {recursive: true, force: true}));
  execFileSync('node', [path.join(dir, 'generated', 'scripts', 'report.js'), 'demo', '--save'],
    {cwd: repo, env: {...process.env, CLAUDE_CONFIG_DIR: claude}, stdio: 'ignore'});
  const fromClaude = fs.readFileSync(file, 'utf8');
  fs.rmSync(file);

  const sent = await run(fakeHost(repo), 'demo --save');
  const fromOpenCode = fs.readFileSync(file, 'utf8');
  // Only the host's own note differs.
  const common = (value) => value.split('\n').filter((l) => !/transcripts after|OpenCode still returns/.test(l));
  assert.deepEqual(common(fromOpenCode), common(fromClaude));
  assert.match(fromOpenCode, /^Saved on \d{4}-\d{2}-\d{2}\n\n# Bobbin run report: demo\n/);
  assert.ok(sent.text.includes('Saved to openspec/changes/demo/bobbin-report.md.'));
});

test('@add-opencode-support an unknown change lists the known ones and saves nothing', async (t) => {
  const repo = repository(t);
  const sent = await run(fakeHost(repo), 'nothing --save');
  assert.equal(sent.text, 'Unknown change "nothing". Known changes in openspec/changes/:\n- demo\n');
  assert.ok(!fs.existsSync(path.join(repo, 'openspec', 'changes', 'nothing')));
});

test('@add-opencode-support bad arguments and errors of the host are answered, not thrown', async (t) => {
  const repo = repository(t);
  for (const [args, expected] of [
    ['', /is not a change name/],
    ['../demo', /is not a change name/],
  ]) {
    assert.match((await run(fakeHost(repo), args)).text, expected);
  }
  const broken = fakeHost(repo);
  broken.ctx.session.list = async () => {
    throw new Error('no server');
  };
  assert.equal((await run(broken, 'demo')).text, 'Bobbin report failed: no server\n');
});

test('@add-opencode-support a session that cannot be read and a compacted one are named', async (t) => {
  const repo = repository(t);
  const messages = {ses_cut: [user(0, '/bobbin:run demo'), {type: 'compaction', time: {created: at(1)}}]};
  const host = fakeHost(repo, {sessions: [session(repo, 'ses_cut'), session(repo, 'ses_bad')], messages});
  const context = host.ctx.session.context;
  host.ctx.session.context = async (input) => {
    if (input.sessionID === 'ses_bad') throw new Error('cannot decode');
    return context(input);
  };
  const sent = await run(host, 'demo');
  assert.match(sent.text, /Compacted sessions: ses_cut\./);
  assert.match(sent.text, /Sessions that OpenCode could not return: ses_bad\./);
});

test('@add-opencode-support the tool saves only on request', async (t) => {
  const repo = repository(t);
  const host = fakeHost(repo, fixture(repo));
  const saved = path.join(repo, 'openspec', 'changes', 'demo', 'bobbin-report.md');
  const {text} = await run(host, 'demo');
  assert.equal(fs.existsSync(saved), false);
  await run(host, 'demo --save');
  assert.ok(fs.readFileSync(saved, 'utf8').includes(text));
});

test('@add-opencode-support a host without the session calls has no report tool', async (t) => {
  const host = fakeHost(repository(t));
  delete host.ctx.session.list;
  assert.equal(await reportTool(host), undefined);
});

// One run of demo.upload with the given attempts, under direct role references only.
async function rolesReport(t, attempts) {
  const repo = repository(t);
  fs.writeFileSync(path.join(repo, 'bobbin.yaml'), CONFIG.replace('{ sonnet: "acme/medium", opus: "acme/large#high" }',
    '{ worker: "acme/medium", escalator: "acme/large", fixer: "acme/medium" }'));
  const sessions = [session(repo, 'ses_conductor')];
  const messages = {ses_conductor: [user(0, '/bobbin:run demo')]};
  attempts.forEach((options, i) => {
    sessions.push(session(repo, `ses_${i}`, {agent: WORKER, parentID: 'ses_conductor'}));
    messages[`ses_${i}`] = attempt('demo.upload', {from: 2 * i + 1, to: 2 * i + 2, ...options});
  });
  const host = fakeHost(repo, {sessions, messages});
  const found = await readRuns(host.ctx, repo.replace(/\\/g, '/'), 'demo', {root: dir});
  return {workers: found.sessions[0].workers, text: (await run(host, 'demo')).text};
}

const row = (models, escalated) => new RegExp(`\\| demo\\.upload \\| done \\| 2 \\| ${models} \\| ${escalated} \\|`);

test('@opencode-model-overrides the role of the brief marks escalation between direct references', async (t) => {
  const {workers, text} = await rolesReport(t, [
    {model: 'medium', role: 'worker', result: 'failed'},
    {model: 'large', role: 'escalator'},
  ]);
  assert.deepEqual(workers.map((w) => [w.model, w.modelRank]), [[null, 0], [null, 1]]);
  assert.match(text, row('acme/medium, acme/large', 'yes'));
});

test('@opencode-model-overrides two roles with the same reference still show the escalation', async (t) => {
  const {text} = await rolesReport(t, [
    {model: 'medium', role: 'worker', result: 'failed'},
    {model: 'medium', role: 'escalator'},
  ]);
  assert.match(text, row('acme/medium, acme/medium', 'yes'));
});

test('@opencode-model-overrides a fixer attempt ranks like a worker, whatever its model', async (t) => {
  const {workers, text} = await rolesReport(t, [
    {model: 'medium', role: 'worker', result: 'failed'},
    {model: 'large', role: 'fixer'},
  ]);
  assert.deepEqual(workers.map((w) => w.modelRank), [0, 0]);
  assert.match(text, row('acme/medium, acme/large', 'no'));
});

test('@opencode-model-overrides a session without MODEL_ROLE keeps the alias ranks', async (t) => {
  const repo = repository(t);
  const host = fakeHost(repo, fixture(repo));
  const found = await readRuns(host.ctx, repo.replace(/\\/g, '/'), 'demo', {root: dir});
  assert.deepEqual(found.sessions[0].workers.map((w) => [w.model, Object.hasOwn(w, 'modelRank')]),
    [['sonnet', false], ['opus', false]]);
  assert.match((await run(host, 'demo')).text, row('acme/medium, acme/large#high', 'yes'));
});

// The same run in the two stored forms. A call is { context: [input, cacheWrite, cacheRead], tools },
// a tool is { claude: [name, input], open: [name, input], output, failed }, and 'compact' is a
// compaction.
function twins(repo) {
  const wt = path.join(repo, '.bobbin', 'worktrees', 'demo.upload');
  const read = (file, output) => ({
    claude: ['Read', {file_path: path.join(wt, file)}], open: ['read', {path: file}], output,
  });
  const shell = {command: 'cd app && npm test -- --token abc'};
  const script = {command: 'node "/plugins/bobbin/scripts/epic.js" start demo'};
  return {
    wt,
    conductor: [
      {context: [1000, 200, 0], tools: [{claude: ['Bash', script], open: ['shell', script], output: 'x'.repeat(400)}]},
      {context: [100, 0, 1200], tools: [{claude: ['Agent', {}], open: ['subagent', {}], output: 'y'.repeat(800)}]},
      {context: [10, 0, 2000], tools: []},
    ],
    worker: [
      {context: [500, 100, 0], tools: [read('src/a.js', 'a'.repeat(2000))]},
      {context: [50, 0, 900], tools: [
        {claude: ['Grep', {}], open: ['grep', {}], output: 'g'.repeat(300)},
        {claude: ['Glob', {}], open: ['glob', {}], output: 'h'.repeat(300)},
        {claude: ['Bash', shell], open: ['shell', shell], output: 'n'.repeat(600)},
      ]},
      {context: [50, 0, 1900], tools: [0, 1, 2].map(() => ({
        claude: ['Edit', {file_path: path.join(wt, 'src/a.js')}], open: ['edit', {path: 'src/a.js'}],
        output: 'no match', failed: true,
      }))},
      'compact',
      {context: [700, 0, 0], tools: [read('src/b.js', 'b'.repeat(1000))]},
      {context: [20, 0, 1000], tools: []},
    ],
  };
}

function claudeLines(calls, brief) {
  let n = 0;
  const lines = [{type: 'user', timestamp: '2026-12-20T10:00:00Z', message: {content: brief}}];
  calls.forEach((call, i) => {
    const timestamp = new Date(at(i + 1)).toISOString();
    if (call === 'compact') {
      lines.push({type: 'system', subtype: 'compact_boundary', timestamp});
      return;
    }
    const [input, write, read] = call.context;
    const ids = call.tools.map(() => `t${n++}`);
    lines.push({
      type: 'assistant', timestamp,
      message: {
        id: `m${i}`, model: 'claude-sonnet-5-5',
        usage: {input_tokens: input, output_tokens: 1, cache_creation_input_tokens: write, cache_read_input_tokens: read},
        content: call.tools.map((t, k) => ({type: 'tool_use', id: ids[k], name: t.claude[0], input: t.claude[1]})),
      },
    });
    lines.push({
      type: 'user', timestamp,
      message: {content: call.tools.map((t, k) => ({type: 'tool_result', tool_use_id: ids[k], content: t.output, is_error: !!t.failed}))},
    });
  });
  return lines.map((l) => JSON.stringify(l)).join('\n');
}

function openMessages(calls, brief) {
  let n = 0;
  return [user(0, brief), ...calls.map((call, i) => {
    if (call === 'compact') return {type: 'compaction', time: {created: at(i + 1)}};
    const [input, write, read] = call.context;
    return assistant(i + 1, call.tools.map((t) => tool(t.open[0], t.open[1], {
      from: i + 1, to: i + 1, output: t.output, status: t.failed ? 'error' : 'completed', id: `t${n++}`,
    })), {used: tokens(input, 1, 0, write, read)});
  })];
}

test('@report-worker-effort equal sessions give the same table on both hosts', async (t) => {
  const repo = repository(t);
  const {wt, conductor, worker} = twins(repo);
  const start = '/bobbin:run demo';
  const brief = 'STORY: demo.upload';

  const claude = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-claude-'));
  t.after(() => fs.rmSync(claude, {recursive: true, force: true}));
  const {slug} = require(path.join(dir, 'generated', 'lib', 'transcripts.js'));
  const {mainCheckout} = require(path.join(dir, 'generated', 'lib', 'git.js'));
  const project = path.join(claude, 'projects', slug(mainCheckout(repo)));
  const sub = path.join(project, 's1', 'subagents');
  fs.mkdirSync(sub, {recursive: true});
  fs.writeFileSync(path.join(project, 's1.jsonl'), claudeLines(conductor, start));
  fs.writeFileSync(path.join(sub, 'agent-1.jsonl'), claudeLines(worker, brief));
  fs.writeFileSync(path.join(sub, 'agent-1.meta.json'), JSON.stringify({agentType: WORKER}));
  const fromClaude = execFileSync('node', [path.join(dir, 'generated', 'scripts', 'report.js'), 'demo'],
    {cwd: repo, encoding: 'utf8', env: {...process.env, CLAUDE_CONFIG_DIR: claude}});

  const host = fakeHost(repo, {
    sessions: [session(repo, 's1'), session(wt, 'agent-1', {agent: WORKER, parentID: 's1'})],
    messages: {s1: openMessages(conductor, start), 'agent-1': openMessages(worker, brief)},
  });
  const fromOpenCode = (await run(host, 'demo')).text;

  const section = (value) => /## What fills the context\n[\s\S]*?(?=\n## |\nCompacted sessions|$)/.exec(value)?.[0].trim();
  assert.equal(section(fromOpenCode), section(fromClaude));
  for (const item of ['starting context', 'read', 'search', 'edit', 'shell: npm', 'src/a.js', 'src/b.js',
    'Bobbin scripts', 'start worker']) {
    assert.ok(section(fromOpenCode).includes(`| ${item} |`), item);
  }
  assert.match(section(fromOpenCode), /\| worker \| edit \| 3 \| 3 \|/);
  assert.ok(!fromOpenCode.includes('abc'), 'no argument of a command is shown');
});

test('@report-worker-effort all reads only parents of worker sessions', async (t) => {
  const repo = repository(t);
  const elsewhere = path.join(os.tmpdir(), 'elsewhere');
  const sessions = [
    session(repo, 'ses_a'),
    session(repo, 'ses_a1', {agent: WORKER, parentID: 'ses_a'}),
    session(repo, 'ses_a2', {agent: WORKER, parentID: 'ses_a'}),
    session(repo, 'ses_plain'),
    session(repo, 'ses_explore', {agent: 'explore', parentID: 'ses_plain'}),
    session(elsewhere, 'ses_far'),
    session(elsewhere, 'ses_far1', {agent: WORKER, parentID: 'ses_far'}),
  ];
  const messages = {
    ses_a: [user(0, 'go'), assistant(1, [], {used: tokens(1000, 1, 0, 0, 0)})],
    ses_a1: attempt('demo.upload', {from: 2, to: 3, used: tokens(500, 1, 0, 0, 0)}),
    ses_a2: attempt('gone.one', {from: 4, to: 5, used: tokens(500, 1, 0, 0, 0)}),
  };
  const host = fakeHost(repo, {sessions, messages});
  const answer = await (await reportTool(host)).execute({all: true});

  assert.deepEqual([...host.read].sort(), ['ses_a', 'ses_a1', 'ses_a2']);
  assert.match(answer.content, /2 workers of 2 changes in 1 session, from 2026-12-20 to 2026-12-20\./);
  assert.match(answer.content, /\| worker \| starting context \| 2 \| - \| 500 \| 100% \|/);
  assert.match(answer.content, /\| conductor \| starting context \| 1 \| - \| 1,000 \| 100% \|/);
  assert.equal(git(repo, 'status', '--porcelain'), '');

  const none = await (await reportTool(fakeHost(repo))).execute({all: true});
  assert.match(none.content, /^No run found/);
});

test('@report-worker-effort the tool needs a change or all', async (t) => {
  const repo = repository(t);
  const host = fakeHost(repo, fixture(repo));
  const tool = await reportTool(host);
  assert.equal(tool.input.required, undefined);
  assert.equal(tool.input.properties.all.type, 'boolean');
  for (const [input, expected] of [
    [{}, /give either a change or all/],
    [{all: false}, /give either a change or all/],
    [{change: 'demo', all: true}, /give either a change or all/],
    [{all: true, save: true}, /save works only with a change/],
  ]) {
    const {content} = await tool.execute(input);
    assert.match(content, /^Bobbin report failed: /, JSON.stringify(input));
    assert.match(content, expected, JSON.stringify(input));
  }
  assert.deepEqual(host.read, []);
  assert.equal(git(repo, 'status', '--porcelain'), '');
});
