'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {compute} = require('../../plugin/lib/report.js');
const {render, renderAll} = require('../../plugin/lib/report-markdown.js');

const u = (input, output = 0) => ({input, output, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0});
const story = (key, done = true) => ({id: `demo.${key}`, key, title: key, tasks: [{done}]});
const worker = (storyId, alias, extra = {}) => ({
  id: `w-${storyId}-${alias}`,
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
  questions: 2,
  fixPrepares: [],
  workers,
  tierRuns: [],
  tierResults: [],
  ...extra,
});
const base = (over) => ({change: 'demo', stories: [], commits: [], worktrees: [], sessions: [], ...over});
const DATE = '2026-12-19';

function rich() {
  const ws = [
    worker('demo.a', 'haiku', {gateBlocks: 2, usage: {'claude-haiku-5-5': u(1000, 500)}}),
    worker('demo.a', 'sonnet', {usage: {'claude-mystery-9': u(7, 8)}}),
  ];
  return compute(base({
    stories: [story('a'), story('b')],
    sessions: [session(ws, {usage: {'claude-sonnet-5-5': u(2000, 100)}, subagentsMissing: true})],
  }));
}

test('@drop-models-json @report @report render shows the story table, totals and the tokens heading', () => {
  const md = render(rich(), {date: DATE});
  assert.match(md, /# .*demo.*2026-12-19/);
  for (const col of ['State', 'Attempts', 'Models', 'Escalated', 'Failed verifications', 'Flaky reruns', 'Time']) {
    assert.ok(md.includes(col), col);
  }
  assert.match(md, /\| demo\.a \| done \| 2 \| haiku, sonnet \| yes \| 2 \| not recorded \| 5m 0s \|/);
  for (const label of ['Done', 'First-attempt pass rate', 'Escalation rate', 'Fix stories', 'Red-epic episodes', 'Questions', 'Sessions', 'Wall-clock time', 'Waiting for the human', 'Active time']) {
    assert.ok(md.includes(`| ${label} |`), label);
  }
  assert.ok(md.includes('## Tokens'));
  assert.ok(md.includes('claude-haiku-5-5'));
});

test('@drop-models-json @report @report render prints words, never 0, for not recorded and n/a', () => {
  const md = render(rich(), {date: DATE});
  assert.match(md, /claude-mystery-9 \| 7 \| 8 \| 0 \| 0 \| 0 \|/);
  assert.ok(md.includes('not recorded'));
  const none = render(compute(base({stories: [story('a', false)]})), {date: DATE});
  assert.match(none, /\| demo\.a \| to do \| missing \| missing \| missing \| missing \| missing \| missing \|/);
  assert.match(none, /\| First-attempt pass rate \| missing \|/);
  for (const label of ['Wall-clock time', 'Waiting for the human', 'Active time']) {
    assert.match(none, new RegExp(`\\| ${label} \\| missing \\|`));
  }
  const empty = render(compute(base({stories: [story('a', false)], sessions: [session([])]})), {date: DATE});
  assert.match(empty, /\| First-attempt pass rate \| n\/a \|/);
});

test('@drop-models-json @report render names the missing sessions, stories and cleanupPeriodDays', () => {
  const md = render(rich(), {date: DATE});
  assert.ok(md.includes('## Missing data'));
  assert.ok(md.includes('demo.b'));
  assert.ok(md.includes('s1'));
  assert.ok(md.includes('cleanupPeriodDays'));
  const noSessions = render(compute(base({stories: [story('a')]})), {date: DATE});
  assert.ok(noSessions.includes('## Missing data'));
  assert.ok(noSessions.includes('cleanupPeriodDays'));
});

test('@report render has no Missing data section when nothing is missing', () => {
  const r = compute(base({
    stories: [story('a')],
    sessions: [session([worker('demo.a', 'haiku', {usage: {'claude-haiku-5-5': u(10)}})])],
  }));
  const md = render(r, {date: DATE});
  assert.ok(!md.includes('Missing data'));
  assert.ok(!md.includes('cleanupPeriodDays'));
});

test('@report render gives the same output for the same input', () => {
  const r = rich();
  assert.equal(render(r, {date: DATE}), render(r, {date: DATE}));
});

test('@report render shows wall-clock, waiting and active time of a run', () => {
  const r = compute(base({
    stories: [story('a')],
    sessions: [session([worker('demo.a', 'haiku')], {
      runStart: '2026-12-19T09:00:00.000Z',
      runEnd: '2026-12-19T09:30:00.000Z',
      waits: [[Date.parse('2026-12-19T09:10:00.000Z'), Date.parse('2026-12-19T09:12:00.000Z')]],
      waitMs: 120000,
    })],
  }));
  const md = render(r, {date: DATE});
  assert.match(md, /\| Wall-clock time \| 30m 0s \|/);
  assert.match(md, /\| Waiting for the human \| 2m 0s \|/);
  assert.match(md, /\| Active time \| 28m 0s \|/);
});

test('@report render shows the split of the active time and the check runs', () => {
  const MIN = 60000;
  const r = compute(base({
    stories: [story('a')],
    sessions: [session([worker('demo.a', 'haiku')], {
      runStart: '2026-12-19T09:00:00.000Z',
      runEnd: '2026-12-19T09:30:00.000Z',
      waits: [],
      waitMs: 0,
      split: {
        buildingMs: 5 * MIN, checkingMs: 20 * MIN, conductorMs: 5 * MIN,
        component: {runs: 2, ms: 10 * MIN, longestMs: 6 * MIN},
        full: {runs: 0, ms: 0, longestMs: 0},
      },
    })],
  }));
  const md = render(r, {date: DATE});
  assert.ok(md.includes('## Time'));
  assert.match(md, /\| - workers building \| 5m 0s \|/);
  assert.match(md, /\| - checks only \(no worker running\) \| 20m 0s \|/);
  assert.match(md, /\| - conductor alone \| 5m 0s \|/);
  assert.match(md, /\| Story checks \(component\) \| 10m 0s in 2 runs, longest 6m 0s \|/);
  assert.match(md, /\| Full-suite checks \| none \|/);
  const old = render(compute(base({stories: [story('a')], sessions: [session([])]})), {date: DATE});
  assert.ok(!old.includes('workers building'));
});

test('@drop-models-json @report-worker-effort render has a Tokens section with total rows, no dollar sign and no cost', () => {
  const md = render(rich(), {date: DATE});
  assert.ok(md.includes('## Tokens'));
  assert.match(md, /\| conductor \| claude-sonnet-5-5 \| 2,000 \| 100 \| 0 \| 0 \| 0 \|/);
  assert.match(md, /\| all \| total \| 3,007 \| 608 \| 0 \| 0 \| 0 \|/);
  assert.ok(!md.includes('$'));
  assert.ok(!/cost/i.test(md));
});

const withContext = (min) => compute(base({
  stories: [story('a')],
  sessions: [session([worker('demo.a', 'haiku', {context: {calls: 2, min: 48903, sum: 110240}})], {
    context: {calls: 3, min, sum: 3 * min + 3000},
  })],
}));

test('@report-context-size context section shows the tip above 50,000', () => {
  const md = render(withContext(82000), {date: DATE});
  assert.ok(md.indexOf('## Context per step') > md.indexOf('## Tokens'));
  assert.match(md, /\| conductor \| 3 \| 82,000 \| 83,000 \|/);
  assert.match(md, /\| workers \| 2 \| 48,903 \| 55,120 \|/);
  assert.match(md, /Each conductor step re-reads at least 82,000 tokens\./);
  assert.ok(md.includes('`/plugin`'));
  assert.ok(md.includes('`/mcp`'));
});

test('@report-context-size no tip at 30,000', () => {
  const md = render(withContext(30000), {date: DATE});
  assert.ok(md.includes('## Context per step'));
  assert.match(md, /\| conductor \| 3 \| 30,000 \| 31,000 \|/);
  assert.ok(!md.includes('re-reads'));
  assert.ok(!render(withContext(50000), {date: DATE}).includes('re-reads'));
});

test('@report-context-size missing sessions show missing and no tip', () => {
  const md = render(compute(base({stories: [story('a', false)]})), {date: DATE});
  assert.ok(md.includes('## Context per step'));
  assert.match(md, /\| conductor \| missing \| missing \| missing \|/);
  assert.match(md, /\| workers \| missing \| missing \| missing \|/);
  assert.ok(!md.includes('re-reads'));
});

test('@drop-models-json render without a session says Tokens: missing', () => {
  const md = render(compute(base({stories: [story('a', false)]})), {date: DATE});
  assert.ok(md.includes('Tokens: missing'));
});

const openCode = (usage) => compute(base({
  stories: [story('a')],
  sessions: [session([worker('demo.a', 'sonnet', {modelRef: 'p/m#high', usage: {'p/m': usage}})])],
}));

test('@add-opencode-support @report-worker-effort render shows reasoning and one cache write, no cache lifetime', () => {
  const md = render(openCode({input: 1000, output: 2, reasoning: 3, cacheWrite: 4, cacheRead: 5}), {date: DATE});
  assert.ok(md.includes('| Source | Model | Input | Output | Reasoning | Cache write | Cache read |'));
  assert.ok(md.includes('| Story | Model | Input | Output | Reasoning | Cache write | Cache read |'));
  assert.match(md, /\| all \| p\/m \| 1,000 \| 2 \| 3 \| 4 \| 5 \|/);
  assert.match(md, /\| demo\.a \| p\/m \| 1,000 \| 2 \| 3 \| 4 \| 5 \|/);
  assert.match(md, /\| demo\.a \| done \| 1 \| p\/m#high \|/);
  assert.ok(!/Cache write (5m|1h)/.test(md));
});

test('@add-opencode-support @report-worker-effort render says missing for a count that was not recorded, not 0', () => {
  const two = compute(base({
    stories: [story('a')],
    sessions: [session([worker('demo.a', 'sonnet', {
      usage: {
        'p/m': {input: 1, output: 2, cacheRead: 0},
        'p/n': {input: 1, output: 2, cacheRead: 0},
      }
    })])],
  }));
  const md = render(two, {date: DATE});
  assert.match(md, /\| workers \| p\/m \| 1 \| 2 \| missing \| missing \| 0 \|/);
  assert.match(md, /\| workers \| total \| 2 \| 4 \| missing \| missing \| 0 \|/);
});

// Both token tables of a run whose one story used the given models.
function tokenTables(models) {
  const usage = Object.fromEntries(models.map((m, i) => [m, u(i + 1, 1)]));
  const md = render(compute(base({
    stories: [story('a')],
    sessions: [session([worker('demo.a', 'haiku', {usage})])],
  })), {date: DATE});
  const section = (title) => md.split(`## ${title}\n`)[1].split('\n## ')[0];
  return {bySource: section('Tokens'), byStory: section('Tokens per story')};
}

const totalsOf = (text) => text.split('\n').filter((l) => l.includes('| total |'));

test('@report-worker-effort one model has no total row', () => {
  const {bySource, byStory} = tokenTables(['m-one']);
  assert.match(bySource, /\| workers \| m-one \|/);
  assert.match(byStory, /\| demo\.a \| m-one \|/);
  assert.deepEqual(totalsOf(bySource), []);
  assert.deepEqual(totalsOf(byStory), []);
});

test('@report-worker-effort two models have one total row', () => {
  const {bySource, byStory} = tokenTables(['m-one', 'm-two']);
  assert.deepEqual(totalsOf(bySource), [
    '| workers | total | 3 | 2 | 0 | 0 | 0 |',
    '| all | total | 3 | 2 | 0 | 0 | 0 |',
  ]);
  assert.deepEqual(totalsOf(byStory), ['| demo.a | total | 3 | 2 | 0 | 0 | 0 |']);
});

// A run with context data: the worker reads one file, the conductor uses no tool.
function contextRun() {
  const read = {tool: 'read', path: '/repo/docs/design.md', chars: 4000, at: 1, failed: false};
  return compute(base({
    main: '/repo',
    platform: 'linux',
    stories: [story('a')],
    sessions: [session([worker('demo.a', 'haiku', {contexts: [30000, 40000], resets: [], results: [read]})], {
      contexts: [42000], resets: [], results: [],
    })],
  }));
}

const useSection = (md) => md.split('## What fills the context\n')[1].split('\n## ')[0];

test('@report-worker-effort the table shows both roles', () => {
  const md = render(contextRun(), {date: DATE});
  assert.ok(md.indexOf('## What fills the context') > md.indexOf('## Context per step'));
  const text = useSection(md);
  assert.ok(text.includes('| Role | Item | Used | Failed | Tokens each | Share of context |'));
  assert.ok(text.includes('| worker | starting context | 1 | - | 30,000 | 86% |'));
  assert.ok(text.includes('| worker | read | 1 | 0 | 1,000 | 1.4% |'));
  assert.ok(text.includes('| worker | docs/design.md | 1 | 0 | 1,000 | 1.4% |'));
  assert.ok(text.includes('| conductor | starting context | 1 | - | 42,000 | 100% |'));
  assert.ok(text.includes('File rows are part of the row `read`. The sizes of tools and files are estimates.'));
});

test('@report-worker-effort a role without rows is named in one line', () => {
  const lines = useSection(render(contextRun(), {date: DATE})).split('\n').filter((l) => l.includes('stands out'));
  assert.equal(lines.length, 1);
  assert.ok(lines[0].includes('No tool or file of the conductor stands out.'));
  assert.ok(!lines[0].includes('of the workers'));
});

test('@report-worker-effort missing sessions show missing', () => {
  const md = render(compute(base({stories: [story('a', false)]})), {date: DATE});
  assert.match(useSection(md), /What fills the context: missing/);
  assert.ok(!useSection(md).includes('| Role |'));
});

test('@report-worker-effort a report without the data has no section', () => {
  assert.ok(!render(rich(), {date: DATE}).includes('What fills the context'));
});

test('@report-worker-effort the view over all runs names its size and dates', () => {
  const all = {
    workers: 4, changes: 3, sessions: 1, first: '2026-12-01', last: '2026-12-19',
    contextUse: contextRun().contextUse,
  };
  const md = renderAll(all);
  assert.ok(md.includes('4 workers of 3 changes in 1 session, from 2026-12-01 to 2026-12-19.'));
  assert.ok(md.includes('| worker | docs/design.md |'));
  assert.match(renderAll({sessions: 0}), /No run found/);
});

test('@add-opencode-support render takes the host texts of the context tip and the cleanup note', () => {
  const texts = {date: DATE, contextAdvice: 'Do it the other way.', cleanupNote: 'Another host forgets.'};
  const tip = render(withContext(82000), texts);
  assert.match(tip, /Each conductor step re-reads at least 82,000 tokens\. Do it the other way\./);
  assert.ok(!tip.includes('`/plugin`'));
  const gone = render(compute(base({stories: [story('a')]})), texts);
  assert.ok(gone.includes('Another host forgets.'));
  assert.ok(!gone.includes('Claude Code'));
});

test('@add-opencode-support render without host texts keeps the Claude ones', () => {
  assert.ok(render(withContext(82000), {date: DATE}).includes('Turn off plugins and MCP servers that this run does not need (`/plugin`, `/mcp`), then start a new session for the next run.'));
  assert.ok(render(compute(base({stories: [story('a')]})), {date: DATE}).includes('Claude Code deletes transcripts after `cleanupPeriodDays` (30 days by default).'));
});

test('@add-opencode-support render keeps the Claude token columns', () => {
  const md = render(rich(), {date: DATE});
  assert.ok(md.includes('| Source | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |'));
  assert.ok(md.includes('| Story | Model | Input | Output | Cache write 5m | Cache write 1h | Cache read |'));
  assert.ok(!md.includes('Reasoning'));
});
