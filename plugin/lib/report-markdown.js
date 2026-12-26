'use strict';
// Markdown text of the run report. render(report, { date }) takes the object of report.compute and
// returns a string; renderAll does the same for report.computeAll. Pure:no I/O, same input gives the same output. Words (missing, not recorded,
// n/a) are printed as words, never as 0. Rules: openspec/specs/run-report/spec.md. Tokens only, no cost.

const MISSING = 'missing';
// Above this smallest conductor context (tokens) the report adds a tip.
const CONTEXT_TIP = 50000;
// The texts that depend on the host; render takes others in their place.
const CONTEXT_ADVICE = 'Turn off plugins and MCP servers that this run does not need (`/plugin`, `/mcp`), then start a new session for the next run.';
const CLEANUP_NOTE = 'Claude Code deletes transcripts after `cleanupPeriodDays` (30 days by default). State, done count and the fix-story floor still come from `tasks.md` and git.';

const cell = (v) => String(v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const isWord = (v) => typeof v === 'string';

function duration(msValue) {
  if (isWord(msValue)) return msValue;
  if (msValue === null || msValue === undefined) return 'n/a';
  const total = Math.round(msValue / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

const count = (n) => (isWord(n) ? n : n === null || n === undefined ? 'n/a' : String(n));
const num = (n) => (isWord(n) ? n : n === null || n === undefined ? 'n/a' : Number(n).toLocaleString('en-US'));
const percent = (p) => (isWord(p) ? p : p === null || p === undefined ? 'n/a' : `${p}%`);

function table(head, rows) {
  const lines = [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`];
  for (const r of rows) lines.push(`| ${r.map(cell).join(' | ')} |`);
  return lines;
}

function storyRow(r) {
  let escalated;
  if (isWord(r.escalated)) escalated = r.escalated;
  else escalated = r.escalated ? 'yes' : 'no';
  const models = isWord(r.models) ? r.models : (r.models.length ? r.models.join(', ') : 'n/a');
  return [r.id, r.state, count(r.attempts), models, escalated, count(r.gateBlocks), count(r.flaky), duration(r.time)];
}

// Token columns as [field, heading]. The cache-lifetime columns appear only when the usage has
// them; reasoning and the single cache write appear for usage without lifetimes.
function tokenColumns(usage) {
  const records = Object.values(usage || {});
  const has = (...keys) => records.some((u) => keys.some((k) => u && u[k] !== undefined));
  const lifetimes = has('cacheWrite5m', 'cacheWrite1h');
  const single = !lifetimes || has('reasoning', 'cacheWrite');
  return [
    ['input', 'Input'],
    ['output', 'Output'],
    ...(single ? [['reasoning', 'Reasoning'], ['cacheWrite', 'Cache write']] : []),
    ...(lifetimes ? [['cacheWrite5m', 'Cache write 5m'], ['cacheWrite1h', 'Cache write 1h']] : []),
    ['cacheRead', 'Cache read'],
  ];
}

// usage: { modelId: { input, output, cacheRead, and either cacheWrite5m, cacheWrite1h or
// reasoning, cacheWrite } }. One row per model, then, for two or more models, a total row that sums
// them. A count that no record has is printed as missing.
function tokenRows(label, usage, columns) {
  const rows = [];
  const sum = {};
  const entries = Object.entries(usage || {});
  const value = (v) => num(v === undefined ? MISSING : v);
  for (const [id, t] of entries) {
    for (const [k] of columns) {
      if (t && t[k] !== undefined) sum[k] = (sum[k] || 0) + t[k];
    }
    rows.push([label, id, ...columns.map(([k]) => value(t && t[k]))]);
  }
  if (entries.length > 1) rows.push([label, 'total', ...columns.map(([k]) => value(sum[k]))]);
  return rows;
}

// context: MISSING, or { conductor, workers } with { calls, min, average } each.
function contextSection(context, advice) {
  const row = (label) => {
    const c = isWord(context) ? {calls: context, min: context, average: context} : context[label];
    return [label, num(c.calls), num(c.min), num(c.average)];
  };
  const lines = ['## Context per step', ''];
  lines.push(...table(['Source', 'Calls', 'Smallest context', 'Average context'], [row('conductor'), row('workers')]), '');
  if (!isWord(context) && context.conductor.min > CONTEXT_TIP) {
    lines.push(`Each conductor step re-reads at least ${num(context.conductor.min)} tokens. ${advice}`, '');
  }
  return lines;
}

const ROLE_NAMES = [['worker', 'workers'], ['conductor', 'conductor']];

// A fraction as percent: one decimal below 10%, whole numbers from there on.
const share = (s) => percent(s * 100 >= 10 ? Math.round(s * 100) : Math.round(s * 1000) / 10);

// rows: MISSING, or the rows of contextUse.
function contextUseSection(rows) {
  const lines = ['## What fills the context', ''];
  if (isWord(rows)) {
    lines.push(`What fills the context: ${rows} (no conductor session found).`, '');
    return lines;
  }
  if (!rows.length) {
    lines.push('No context recorded.', '');
    return lines;
  }
  const dash = (n) => (n === null ? '-' : num(n));
  lines.push(...table(
    ['Role', 'Item', 'Used', 'Failed', 'Tokens each', 'Share of context'],
    rows.map((r) => [r.role, r.item, num(r.used), dash(r.failed), dash(r.tokens), share(r.share)]),
  ), '');
  // A role that has its starting context and nothing else.
  const quiet = ROLE_NAMES
    .filter(([role]) => {
      const own = rows.filter((r) => r.role === role);
      return own.length > 0 && own.every((r) => r.kind === 'start');
    })
    .map(([, name]) => `No tool or file of the ${name} stands out.`);
  lines.push(['File rows are part of the row `read`. The sizes of tools and files are estimates.', ...quiet].join(' '), '');
  return lines;
}

const text = (lines) => `${lines.join('\n').replace(/\n+$/, '')}\n`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The report over all runs, from the object of report.computeAll.
function renderAll(report, {date} = {}) {
  if (!report.sessions) return 'No run found: no session of this repository started a Bobbin worker.\n';
  const range = report.first && report.last ? `, from ${report.first} to ${report.last}` : '';
  return text([
    `# Bobbin run report: all runs${date ? ` (${date})` : ''}`, '',
    `${plural(report.workers, 'worker')} of ${plural(report.changes, 'change')} in ${plural(report.sessions, 'session')}${range}.`, '',
    ...contextUseSection(report.contextUse),
  ]);
}

// contextAdvice follows the first sentence of the context tip; cleanupNote closes the Missing data
// section.
function render(report, {date, contextAdvice = CONTEXT_ADVICE, cleanupNote = CLEANUP_NOTE} = {}) {
  const t = report.totals;
  const out = [];
  out.push(`# Bobbin run report: ${report.change}${date ? ` (${date})` : ''}`, '');

  out.push('## Stories', '');
  const all = [...report.rows, ...(report.fixRows || [])];
  if (all.length === 0) out.push('No stories found.');
  else {
    out.push(...table(
      ['Story', 'State', 'Attempts', 'Models', 'Escalated', 'Failed verifications', 'Flaky reruns', 'Time'],
      all.map(storyRow),
    ));
  }
  out.push('');

  out.push('## Totals', '');
  const totalRows = [
    ['Done', `${t.done} of ${t.total}`],
    ['First-attempt pass rate', percent(t.firstAttemptPassPercent)],
    ['Escalation rate', percent(t.escalationPercent)],
    ['Fix stories', count(t.fixStories)],
    ['Red-epic episodes', count(t.redEpisodes)],
    ['Questions', count(t.questions)],
    ['Sessions', count(t.sessions)],
  ];
  out.push(...table(['Number', 'Value'], totalRows), '');

  out.push('## Time', '');
  const timeRows = [
    ['Wall-clock time', duration(t.wallClock)],
    ['Waiting for the human', duration(t.waiting)],
    ['Active time', duration(t.active)],
  ];
  const sp = t.split;
  if (sp && !isWord(sp)) {
    const checkRow = (c) => (c.runs ? `${duration(c.ms)} in ${c.runs} run${c.runs === 1 ? '' : 's'}, longest ${duration(c.longestMs)}` : 'none');
    timeRows.push(
      ['- workers building', duration(sp.buildingMs)],
      ['- checks only (no worker running)', duration(sp.checkingMs)],
      ['- conductor alone', duration(sp.conductorMs)],
      ['Story checks (component)', checkRow(sp.component)],
      ['Full-suite checks', checkRow(sp.full)],
    );
  }
  out.push(...table(['Part', 'Time'], timeRows), '');
  if (sp && !isWord(sp)) {
    out.push('The three `-` rows add up to the active time. Check rows count each run in full, so they can overlap with workers and with each other.', '');
  }

  out.push('## Tokens', '');
  const columns = tokenColumns(isWord(t.tokens) ? {} : t.tokens.all.usage);
  const headings = columns.map(([, heading]) => heading);
  if (isWord(t.tokens)) {
    out.push(`Tokens: ${t.tokens} (no conductor session found).`);
  } else {
    const rows = ['conductor', 'workers', 'all'].flatMap((k) => tokenRows(k, t.tokens[k].usage, columns));
    if (rows.length) out.push(...table(['Source', 'Model', ...headings], rows));
    else out.push('No tokens recorded.');
  }
  out.push('');

  out.push(...contextSection(t.context, contextAdvice));
  if (report.contextUse !== undefined) out.push(...contextUseSection(report.contextUse));

  const withUsage = all.filter((r) => r.usage && !isWord(r.usage) && Object.keys(r.usage).length);
  if (withUsage.length) {
    out.push('## Tokens per story', '');
    const rows = [];
    for (const r of withUsage) rows.push(...tokenRows(r.id, r.usage, columns));
    out.push(...table(['Story', 'Model', ...headings], rows), '');
  }

  const m = report.missing || {};
  if (m.noSessions || (m.stories && m.stories.length) || (m.subagents && m.subagents.length)) {
    out.push('## Missing data', '');
    if (m.noSessions) out.push('- No conductor session was found. Numbers that need transcripts show `missing`.');
    if (m.stories && m.stories.length) out.push(`- Done stories without a worker transcript: ${m.stories.join(', ')}.`);
    if (m.subagents && m.subagents.length) out.push(`- Sessions whose subagents folder is missing: ${m.subagents.join(', ')}.`);
    out.push('', cleanupNote, '');
  }

  return text(out);
}

module.exports = {render, renderAll, MISSING};
