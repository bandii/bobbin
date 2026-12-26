'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {execFileSync} = require('child_process');

const {compute, computeAll, collect, collectAll} = require('../../plugin/lib/report.js');
const {slug, findRuns} = require('../../plugin/lib/transcripts.js');

const M = 1e6;

// --- compute ----------------------------------------------------------------------------------

const story = (key, done = true) => ({id: `demo.${key}`, key, title: key, tasks: [{done}]});
const worker = (storyId, alias, extra = {}) => ({
  id: `w-${storyId}-${alias}-${Math.random()}`,
  story: storyId,
  result: 'done',
  gateBlocks: 0,
  model: alias,
  start: '2026-12-19T10:00:00.000Z',
  end: '2026-12-19T10:05:00.000Z',
  usage: {},
  ...extra,
});
const session = (workers = [], extra = {}) => ({
  id: 's1',
  start: '2026-12-19T09:00:00.000Z',
  end: '2026-12-19T11:00:00.000Z',
  usage: {},
  questions: 0,
  fixPrepares: [],
  tierRuns: [],
  tierResults: [],
  workers,
  subagentsMissing: false,
  ...extra,
});
const base = (over) => ({change: 'demo', stories: [], commits: [], worktrees: [], sessions: [], ...over});

test('@report compute: totals of six stories, five first-attempt passes and one escalation', () => {
  const keys = ['a', 'b', 'c', 'd', 'e', 'f'];
  const ws = keys.map((k) => worker(`demo.${k}`, 'haiku'));
  ws.push(worker('demo.f', 'sonnet', {start: '2026-12-19T10:10:00.000Z', end: '2026-12-19T10:20:00.000Z'}));
  const r = compute(base({stories: keys.map((k) => story(k)), sessions: [session(ws)]}));
  assert.equal(r.totals.done, 6);
  assert.equal(r.totals.total, 6);
  assert.equal(r.totals.firstAttemptPassPercent, 83);
  assert.equal(r.totals.escalationPercent, 17);
});

test('@report compute: an escalated story has two attempts, both models and escalated', () => {
  const ws = [
    worker('demo.a', 'haiku'),
    worker('demo.a', 'sonnet', {start: '2026-12-19T10:10:00.000Z', end: '2026-12-19T10:20:00.000Z'}),
  ];
  const r = compute(base({stories: [story('a')], sessions: [session(ws)]}));
  const row = r.rows[0];
  assert.equal(row.attempts, 2);
  assert.deepEqual(row.models, ['haiku', 'sonnet']);
  assert.equal(row.escalated, true);
  assert.equal(row.time, 20 * 60 * 1000);
});

test('@report compute: a retry on the same or a weaker model is not an escalation', () => {
  const ws = [worker('demo.a', 'sonnet'), worker('demo.a', 'haiku', {start: '2026-12-19T10:10:00.000Z'})];
  const r = compute(base({stories: [story('a')], sessions: [session(ws)]}));
  assert.equal(r.rows[0].escalated, false);
});

test('@report compute: three workers are linked to the story and gate blocks are counted', () => {
  const ws = [
    worker('demo.parser', 'haiku', {gateBlocks: 2, start: '2026-12-19T10:00:00.000Z'}),
    worker('demo.parser', 'haiku', {gateBlocks: 1, start: '2026-12-19T10:10:00.000Z'}),
    worker('demo.parser', 'sonnet', {gateBlocks: 0, start: '2026-12-19T10:20:00.000Z'}),
  ];
  const r = compute(base({change: 'demo', stories: [story('parser')], sessions: [session(ws)]}));
  assert.equal(r.rows[0].attempts, 3);
  assert.equal(r.rows[0].gateBlocks, 3);
});

test('@report compute: flaky reruns are not recorded without a tier result, and a recorded one counts 1', () => {
  const a = compute(base({stories: [story('a')], sessions: [session([worker('demo.a', 'haiku')])]}));
  assert.equal(a.rows[0].flaky, 'not recorded');
  const b = compute(base({
    stories: [story('a')],
    sessions: [session([worker('demo.a', 'haiku')], {
      tierResults: [{
        tier: 'component',
        story: 'demo.a',
        flaky: ['step one']
      }]
    })],
  }));
  assert.equal(b.rows[0].flaky, 1);
});

test('@report compute: failed full runs in a row are one red-epic episode, a later failure a second', () => {
  const full = (exitCode) => ({form: 'full', story: null, exitCode});
  const r = compute(base({
    sessions: [session([], {tierRuns: [full(1), full(1), full(0), full(1)]})],
  }));
  assert.equal(r.totals.redEpisodes, 2);
});

// A run whose conductor made one background call per command and then read each output.
function redEpisodesOf(calls) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-red-'));
  const line = (type, content) => JSON.stringify({type, timestamp: '2026-12-19T09:00:00.000Z', message: {content}});
  const lines = [JSON.stringify({type: 'queue-operation', content: '/bobbin:run demo'})];
  calls.forEach(({command, exitCode, output}, i) => {
    lines.push(
      line('assistant', [{type: 'tool_use', id: `c${i}`, name: 'Bash', input: {command, run_in_background: true}}]),
      line('user', [{type: 'tool_result', tool_use_id: `c${i}`, content: 'Command running in background'}]),
      line('user', `<task-notification><tool-use-id>c${i}</tool-use-id><summary>exit code ${exitCode}</summary></task-notification>`),
      line('user', [{type: 'tool_result', tool_use_id: `r${i}`, content: output}]),
    );
  });
  fs.writeFileSync(path.join(dir, 's1.jsonl'), lines.join('\n'));
  return compute(base({sessions: findRuns(dir, 'demo')})).totals.redEpisodes;
}

const landCall = (stage, full, exitCode = stage ? 1 : 0) => ({
  command: 'node tier.js land demo.a --change demo --message x',
  exitCode,
  output: JSON.stringify({landing: true, story: 'demo.a', change: 'demo', ok: !stage, stage, component: null, full}),
});
const fullResult = (ok) => ({tier: 'full', ok, steps: [], flaky: [], ms: 1});

test('@epic-land land with stage full is one red episode', () => {
  assert.equal(redEpisodesOf([landCall('full', fullResult(false))]), 1);
  // Failures of landing calls and of tier.js full runs are one list, in transcript order.
  const fullCall = (exitCode) => ({command: 'node tier.js full demo', exitCode, output: 'x'});
  assert.equal(redEpisodesOf([landCall('full', fullResult(false)), fullCall(1)]), 1);
  assert.equal(redEpisodesOf([fullCall(1), landCall(null, fullResult(true)), fullCall(1)]), 2);
});

test('@epic-land land that fails at tier 2 is not red', () => {
  assert.equal(redEpisodesOf([landCall('component', null)]), 0);
  assert.equal(redEpisodesOf([landCall('full-waiting', null, 3), landCall('full-deferred', null, 3)]), 0);
});

test('@report compute: fix stories in two sessions count as two', () => {
  const r = compute(base({
    sessions: [
      session([], {id: 's1', fixPrepares: ['demo.fix-1']}),
      session([], {id: 's2', fixPrepares: ['demo.fix-1']}),
    ],
  }));
  assert.equal(r.totals.fixStories, 2);
});

test('@report compute: fix commits are the floor when transcripts are gone', () => {
  const r = compute(base({commits: ['demo.fix-1', 'demo.fix-2']}));
  assert.equal(r.totals.fixStories, 2);
});

test('@report compute: wall-clock time per story and the summed session time', () => {
  const s1 = session([worker('demo.a', 'haiku')], {
    id: 's1',
    start: '2026-12-19T09:00:00.000Z',
    end: '2026-12-19T10:00:00.000Z'
  });
  const s2 = session([], {id: 's2', start: '2026-12-19T12:00:00.000Z', end: '2026-12-19T12:30:00.000Z'});
  const r = compute(base({stories: [story('a')], sessions: [s1, s2]}));
  assert.equal(r.rows[0].time, 5 * 60 * 1000);
  assert.equal(r.totals.time, 90 * 60 * 1000);
  assert.equal(r.totals.sessions, 2);
});

test('@report compute: an old run takes states from stories and git, transcript numbers are missing', () => {
  const r = compute(base({
    stories: [story('a', true), story('b', false), story('c', false), story('d', false)],
    commits: ['demo.b'],
    worktrees: ['demo.c'],
  }));
  assert.deepEqual(r.rows.map((x) => x.state), ['done', 'done', 'running', 'to do']);
  assert.equal(r.totals.done, 2);
  assert.equal(r.rows[0].attempts, 'missing');
  assert.equal(r.totals.firstAttemptPassPercent, 'missing');
  assert.equal(r.totals.tokens, 'missing');
  assert.equal(r.missing.noSessions, true);
  assert.deepEqual(r.missing.stories, ['demo.a', 'demo.b']);
});

test('@report compute: a done story without a worker is listed as missing', () => {
  const r = compute(base({
    stories: [story('a'), story('b')],
    sessions: [session([worker('demo.a', 'haiku')], {subagentsMissing: false}), session([], {
      id: 's2',
      subagentsMissing: true
    })],
  }));
  assert.deepEqual(r.missing.stories, ['demo.b']);
  assert.deepEqual(r.missing.subagents, ['s2']);
});

test('@report compute: tokens split into conductor and workers', () => {
  const u = (input) => ({'claude-haiku-5-5': {input, output: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0}});
  const r = compute(base({
    stories: [story('a')],
    sessions: [session([worker('demo.a', 'haiku', {usage: u(M)})], {usage: u(M)})],
  }));
  assert.equal(r.totals.tokens.all.usage['claude-haiku-5-5'].input, 2 * M);
});

const use = (input, output = 0) => ({input, output, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0});

test('@drop-models-json compute: conductor, worker and total usage of one model are right', () => {
  const r = compute(base({
    stories: [story('a')],
    sessions: [session([worker('demo.a', 'haiku', {usage: {m1: use(30, 4)}})], {usage: {m1: use(10, 1)}})],
  }));
  assert.equal(r.totals.tokens.conductor.usage.m1.input, 10);
  assert.equal(r.totals.tokens.workers.usage.m1.input, 30);
  assert.equal(r.totals.tokens.all.usage.m1.input, 40);
  assert.equal(r.totals.tokens.all.usage.m1.output, 5);
});

test('@drop-models-json compute: a model ID the plugin has never seen keeps its tokens', () => {
  const r = compute(base({
    stories: [story('a')],
    sessions: [session([worker('demo.a', 'haiku', {usage: {'claude-mystery-9': use(5, 6)}})])],
  }));
  assert.equal(r.totals.tokens.workers.usage['claude-mystery-9'].input, 5);
  assert.equal(r.rows[0].usage['claude-mystery-9'].output, 6);
});

test('@drop-models-json compute: an attempt with haiku and then sonnet is still escalated', () => {
  const ws = [worker('demo.a', 'haiku'), worker('demo.a', 'sonnet', {start: '2026-12-19T10:10:00.000Z'})];
  const r = compute(base({stories: [story('a')], sessions: [session(ws)]}));
  assert.equal(r.rows[0].escalated, true);
});

test('@drop-models-json compute: no story row has a cost field', () => {
  const r = compute(base({stories: [story('a')], sessions: [session([worker('demo.a', 'haiku')])]}));
  for (const row of [...r.rows, ...r.fixRows]) assert.ok(!('cost' in row));
  assert.ok(!('prices_date' in r));
});

test('@report-context-size context totals add calls and keep the smallest', () => {
  const ctx = (calls, min, sum) => ({context: {calls, min, sum}});
  const s1 = session([worker('demo.a', 'haiku', ctx(2, 40000, 90000))], {id: 's1', ...ctx(3, 80000, 255000)});
  const s2 = session([worker('demo.a', 'sonnet', ctx(1, 30000, 30001))], {id: 's2', ...ctx(1, 60000, 60000)});
  const r = compute(base({stories: [story('a')], sessions: [s1, s2]}));
  assert.deepEqual(r.totals.context, {
    conductor: {calls: 4, min: 60000, average: 78750},
    workers: {calls: 3, min: 30000, average: 40000},
  });
  assert.equal(compute(base({})).totals.context, 'missing');
});

const read = (file) => ({tool: 'read', path: file, chars: 4000, at: 1, failed: false});
const recordOf = (file) => ({contexts: [10000, 20000], resets: [], results: [read(file)]});

test('@report-worker-effort compute uses the workers of the change only', () => {
  const ws = [
    worker('demo.a', 'haiku', recordOf('/repo/mine.js')),
    worker('other.a', 'haiku', recordOf('/repo/theirs.js')),
  ];
  const data = base({
    main: '/repo', platform: 'linux', stories: [story('a')],
    sessions: [session(ws, recordOf('/repo/conducted.js'))],
  });
  const rows = compute(data).contextUse;
  assert.deepEqual(rows.filter((r) => r.kind === 'file').map((r) => [r.role, r.item]),
    [['worker', 'mine.js'], ['conductor', 'conducted.js']]);
  assert.equal(rows.find((r) => r.role === 'worker' && r.kind === 'start').used, 1);
  assert.equal(compute(base({})).contextUse, 'missing');
  // A reader that gives no contexts leaves the table out.
  assert.ok(!('contextUse' in compute(base({sessions: [session([worker('demo.a', 'haiku')])]}))));
});

test('@report-worker-effort computeAll counts workers, changes, sessions and dates', () => {
  const at = (day) => ({start: `2026-12-${day}T09:00:00.000Z`, end: `2026-12-${day}T10:00:00.000Z`});
  const sessions = [
    session([worker('demo.a', 'haiku', {...recordOf('/repo/a.js'), ...at('20')}),
      worker('demo.b', 'haiku', at('20'))], {id: 's1', ...at('19')}),
    session([worker('other.a', 'haiku', at('22')), worker(null, 'haiku', at('21'))], {id: 's2', ...at('21')}),
  ];
  const {contextUse, ...counts} = computeAll({main: '/repo', platform: 'linux', sessions});
  assert.deepEqual(counts, {workers: 4, changes: 2, sessions: 2, first: '2026-12-19', last: '2026-12-22'});
  assert.ok(contextUse.some((r) => r.item === 'a.js'));
  assert.deepEqual(computeAll({sessions: []}),
    {workers: 0, changes: 0, sessions: 0, first: null, last: null, contextUse: 'missing'});

  const {main, env} = makeRepo();
  const projects = path.join(env.CLAUDE_CONFIG_DIR, 'projects', slug(main));
  const sub = path.join(projects, 's1', 'subagents');
  fs.mkdirSync(sub, {recursive: true});
  fs.writeFileSync(path.join(projects, 's1.jsonl'), '');
  fs.writeFileSync(path.join(sub, 'agent-1.jsonl'), JSON.stringify({
    type: 'user', timestamp: '2026-12-19T09:00:00.000Z', message: {content: 'STORY: demo.add'},
  }));
  fs.writeFileSync(path.join(sub, 'agent-1.meta.json'), JSON.stringify({agentType: 'bobbin:bobbin-worker'}));
  const before = snapshot(main);
  const all = computeAll(collectAll(main, {env}));
  assert.deepEqual([all.workers, all.changes, all.sessions], [1, 1, 1]);
  assert.deepEqual(snapshot(main), before);
});

// --- collect ----------------------------------------------------------------------------------

function sh(cwd, ...args) {
  return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  });
}

const TASKS = [
  '## 1. Add', 'Story: add', 'Paths: src/a.js', '', '- [ ] 1.1 add', '',
  '## 2. Mul', 'Story: mul', 'Paths: src/m.js', '', '- [ ] 2.1 mul', '',
  '## 3. Div', 'Story: div', 'Paths: src/d.js', '', '- [ ] 3.1 div', '',
].join('\n');

function makeRepo() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-report-')));
  const main = path.join(root, 'repo');
  fs.mkdirSync(path.join(main, 'openspec', 'changes', 'demo'), {recursive: true});
  fs.mkdirSync(path.join(main, 'openspec', 'changes', 'archive'), {recursive: true});
  fs.mkdirSync(path.join(main, 'openspec', 'changes', 'other'), {recursive: true});
  fs.writeFileSync(path.join(main, 'openspec', 'changes', 'demo', 'tasks.md'), TASKS);
  fs.writeFileSync(path.join(main, 'openspec', 'changes', 'other', 'tasks.md'), '## 1. X\n');
  fs.writeFileSync(path.join(main, 'openspec', 'changes', 'archive', 'x.md'), 'x');
  sh(main.replace(/repo$/, ''), 'init', '-q', main);
  sh(main, 'add', '.');
  sh(main, 'commit', '-q', '-m', 'start');
  const env = {CLAUDE_CONFIG_DIR: path.join(root, 'claude')};
  return {root, main, env};
}

function snapshot(dir) {
  const out = [];
  const walk = (d) => {
    for (const n of fs.readdirSync(d)) {
      if (n === '.git') continue;
      const p = path.join(d, n);
      if (fs.statSync(p).isDirectory()) walk(p);
      else out.push(`${p}:${fs.readFileSync(p, 'utf8')}`);
    }
  };
  walk(dir);
  return out.sort();
}

test('@report collect: done, running and to do come from git and worktrees', () => {
  const {main, env} = makeRepo();
  sh(main, 'commit', '-q', '--allow-empty', '-m', 'epic commit', '-m', 'Story: demo.add');
  fs.mkdirSync(path.join(main, '.bobbin', 'worktrees', 'demo.mul'), {recursive: true});
  const projects = path.join(env.CLAUDE_CONFIG_DIR, 'projects', slug(main));
  fs.mkdirSync(projects, {recursive: true});
  fs.writeFileSync(path.join(projects, 's1.jsonl'), [
    JSON.stringify({type: 'queue-operation', content: '/bobbin:run demo', timestamp: '2026-12-19T09:00:00.000Z'}),
    JSON.stringify({
      type: 'assistant',
      timestamp: '2026-12-19T09:01:00.000Z',
      message: {id: 'm1', model: 'claude-sonnet-5-5', usage: {input_tokens: 10, output_tokens: 5}, content: []}
    }),
  ].join('\n'));
  const before = snapshot(main);

  const data = collect(main, 'demo', {env});
  assert.equal(data.known, true);
  assert.equal(data.sessions.length, 1);
  const r = compute(data);
  assert.deepEqual(r.rows.map((x) => [x.id, x.state]), [['demo.add', 'done'], ['demo.mul', 'running'], ['demo.div', 'to do']]);
  assert.deepEqual(snapshot(main), before);
});

test('@report collect: a Story commit only on a story branch with a worktree is running, not done', () => {
  const {main, env} = makeRepo();
  sh(main, 'branch', 'bobbin-story/demo.mul');
  sh(main, 'switch', '-q', 'bobbin-story/demo.mul');
  sh(main, 'commit', '-q', '--allow-empty', '-m', 'integrated', '-m', 'Story: demo.mul');
  sh(main, 'switch', '-q', '-');
  fs.mkdirSync(path.join(main, '.bobbin', 'worktrees', 'demo.mul'), {recursive: true});
  const data = collect(main, 'demo', {env});
  assert.ok(!data.commits.includes('demo.mul'));
  const r = compute(data);
  assert.equal(r.rows.find((x) => x.id === 'demo.mul').state, 'running');
});

test('@report collect: a Story demo.addx commit does not make demo.add done', () => {
  const {main, env} = makeRepo();
  sh(main, 'commit', '-q', '--allow-empty', '-m', 'other', '-m', 'Story: demo.addx');
  const r = compute(collect(main, 'demo', {env}));
  assert.equal(r.rows.find((x) => x.id === 'demo.add').state, 'to do');
});

test('@report collect: an unknown change gives known false and the change folders without archive', () => {
  const {main, env} = makeRepo();
  const data = collect(main, 'nope', {env});
  assert.equal(data.known, false);
  assert.deepEqual(data.changes, ['demo', 'other']);
  assert.equal(compute(data).known, false);
});

// --- time (@report.time) ----------------------------------------------------------------------

const MIN = 60 * 1000;
const T0 = Date.parse('2026-12-19T09:00:00.000Z');
const iso = (min) => new Date(T0 + min * MIN).toISOString();
const timed = (workers, over) => session(workers, {
  start: iso(-9), end: iso(60), runStart: iso(0), runEnd: iso(30), waits: [], waitMs: 0, ...over,
});

test('@report compute: wall-clock is the run interval, not planning or later work', () => {
  const r = compute(base({
    stories: [story('a')],
    sessions: [timed([worker('demo.a', 'haiku', {start: iso(1), end: iso(2)})])]
  }));
  assert.equal(r.totals.wallClock, 30 * MIN);
  assert.equal(r.totals.waiting, 0);
  assert.equal(r.totals.active, 30 * MIN);
});

test('@report compute: waiting for the human is taken from the active time', () => {
  const waits = [[T0 + 3 * MIN, T0 + 5 * MIN], [T0 + 10 * MIN, T0 + 14 * MIN]];
  const r = compute(base({sessions: [timed([], {waits, waitMs: 6 * MIN})]}));
  assert.equal(r.totals.wallClock, 30 * MIN);
  assert.equal(r.totals.waiting, 6 * MIN);
  assert.equal(r.totals.active, 24 * MIN);
});

test('@report compute: story time is its span minus the waits inside it', () => {
  const waits = [[T0 + 3 * MIN, T0 + 5 * MIN], [T0 + 20 * MIN, T0 + 25 * MIN]];
  const w = worker('demo.a', 'haiku', {start: iso(2), end: iso(10)});
  const r = compute(base({stories: [story('a')], sessions: [timed([w], {waits, waitMs: 7 * MIN})]}));
  assert.equal(r.rows[0].time, 6 * MIN);
});

test('@report compute: times are the same when computed twice, and missing without sessions', () => {
  const data = base({stories: [story('a')], sessions: [timed([worker('demo.a', 'haiku')])]});
  assert.deepEqual(compute(data).totals, compute(data).totals);
  const none = compute(base({stories: [story('a')]})).totals;
  assert.equal(none.wallClock, 'missing');
  assert.equal(none.waiting, 'missing');
  assert.equal(none.active, 'missing');
});

test('@report compute: sums the split of the active time over sessions, null for old data', () => {
  const runs = (n, m, l) => ({runs: n, ms: m * MIN, longestMs: l * MIN});
  const split = (b, c, k, comp, full) => ({
    buildingMs: b * MIN,
    checkingMs: c * MIN,
    conductorMs: k * MIN,
    component: comp,
    full
  });
  const r = compute(base({
    sessions: [
      timed([], {split: split(5, 20, 5, runs(2, 10, 6), runs(1, 8, 8))}),
      timed([], {split: split(1, 2, 3, runs(1, 1, 1), runs(2, 4, 3))}),
    ]
  }));
  assert.deepEqual(r.totals.split, split(6, 22, 8, runs(3, 11, 6), runs(3, 12, 8)));
  assert.equal(compute(base({sessions: [timed([])]})).totals.split, null);
  assert.equal(compute(base({})).totals.split, 'missing');
});

// --- OpenCode records (@add-opencode-support) -------------------------------------------------

const neutral = (input, output, reasoning, cacheWrite, cacheRead) => ({
  input,
  output,
  reasoning,
  cacheWrite,
  cacheRead
});

test('@add-opencode-support compute: aliases decide escalation, full references are shown', () => {
  const ws = [
    worker('demo.a', 'sonnet', {modelRef: 'zeta/small#high'}),
    worker('demo.a', 'opus', {modelRef: 'alpha/large', start: '2026-12-19T10:10:00.000Z'}),
  ];
  const row = compute(base({stories: [story('a')], sessions: [session(ws)]})).rows[0];
  assert.deepEqual(row.models, ['zeta/small#high', 'alpha/large']);
  assert.equal(row.escalated, true);
  // The same references with the same alias are not an escalation.
  const same = ws.map((w) => ({...w, model: 'sonnet'}));
  assert.equal(compute(base({stories: [story('a')], sessions: [session(same)]})).rows[0].escalated, false);
});

test('@add-opencode-support compute: reasoning and one cache write are summed without cache lifetimes', () => {
  const ws = [worker('demo.a', 'sonnet', {usage: {'p/m': neutral(1, 2, 3, 4, 5)}})];
  const r = compute(base({
    stories: [story('a')],
    sessions: [session(ws, {usage: {'p/m': neutral(10, 20, 30, 40, 50)}})],
  }));
  assert.deepEqual(r.totals.tokens.all.usage['p/m'], neutral(11, 22, 33, 44, 55));
  assert.deepEqual(r.rows[0].usage['p/m'], neutral(1, 2, 3, 4, 5));
});

test('@add-opencode-support compute: an absent count stays absent, Claude records keep their fields', () => {
  const claude = {input: 1, output: 2, cacheWrite5m: 3, cacheWrite1h: 4, cacheRead: 5};
  const ws = [worker('demo.a', 'haiku', {usage: {c: claude, o: {input: 6}}})];
  const r = compute(base({stories: [story('a')], sessions: [session(ws)]}));
  assert.deepEqual(r.rows[0].usage, {c: claude, o: {input: 6}});
  assert.deepEqual(r.rows[0].models, ['haiku']);
});

// --- recorded role ranks (@opencode-model-overrides) --------------------------------------------

test('@opencode-model-overrides compute: recorded role ranks decide escalation on the same reference', () => {
  const ref = 'zeta/small#high';
  const attempt = (storyId, modelRank, extra = {}) =>
    worker(storyId, 'sonnet', {modelRef: ref, modelRank, ...extra});
  const r = compute(base({
    stories: [story('a')],
    sessions: [session([
      attempt('demo.a', 0),
      attempt('demo.a', 1, {start: '2026-12-19T10:10:00.000Z'}),
      attempt('demo.fix-1', 0),
      attempt('demo.fix-1', 1, {start: '2026-12-19T10:10:00.000Z'}),
      worker('demo.fix-2', 'sonnet', {modelRef: ref, modelRank: 0}),
      worker('demo.fix-2', 'opus', {modelRef: ref, modelRank: 0, start: '2026-12-19T10:10:00.000Z'}),
    ])],
  }));
  // Both attempts of the story run the same alias and reference; only the recorded ranks differ.
  assert.deepEqual(r.rows[0].models, [ref, ref]);
  assert.equal(r.rows[0].escalated, true);
  assert.equal(r.fixRows[0].escalated, true);
  // The fixer (rank 0) after the worker (rank 0) is no escalation, whatever the aliases say.
  assert.equal(r.fixRows[1].escalated, false);
});

test('@opencode-model-overrides compute: records without a rank fall back to the alias, a rank beats it', () => {
  // Old records keep the alias behavior: a stronger second model is an escalation.
  const up = [worker('demo.a', 'haiku'), worker('demo.a', 'sonnet', {start: '2026-12-19T10:10:00.000Z'})];
  assert.equal(compute(base({stories: [story('a')], sessions: [session(up)]})).rows[0].escalated, true);
  const down = [worker('demo.b', 'sonnet'), worker('demo.b', 'haiku', {start: '2026-12-19T10:10:00.000Z'})];
  assert.equal(compute(base({stories: [story('b')], sessions: [session(down)]})).rows[0].escalated, false);
  // The alias ranks here say an escalation (sonnet to opus); the recorded ranks win.
  const mixed = [
    worker('demo.c', 'sonnet', {modelRank: 1}),
    worker('demo.c', 'opus', {modelRank: 0, start: '2026-12-19T10:10:00.000Z'}),
  ];
  assert.equal(compute(base({stories: [story('c')], sessions: [session(mixed)]})).rows[0].escalated, false);
});
