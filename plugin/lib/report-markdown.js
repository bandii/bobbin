'use strict';
// Markdown text of the run report. render(report, { date }) takes the object of report.compute and
// returns a string. Pure: no I/O, same input gives the same output. Words (missing, not recorded,
// unknown, n/a) are printed as words, never as 0. Rules: openspec/changes/report design.md 6 to 8.

const MISSING = 'missing';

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
const money = (c) => (isWord(c) ? c : c === null || c === undefined ? 'unknown' : `$${Number(c).toFixed(4)}`);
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

function tokenRows(label, usageCost) {
  const rows = [];
  for (const [id, m] of Object.entries((usageCost && usageCost.models) || {})) {
    const t = m.tokens;
    rows.push([label, id, num(t.input), num(t.output), num(t.cacheWrite5m), num(t.cacheWrite1h), num(t.cacheRead), money(m.cost)]);
  }
  return rows;
}

const TOKEN_HEAD = ['Source', 'Model', 'Input', 'Output', 'Cache write 5m', 'Cache write 1h', 'Cache read', 'Cost'];

function render(report, { date } = {}) {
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

  out.push(`## Estimated cost (USD, prices of ${report.prices_date})`, '');
  if (isWord(t.tokens)) {
    out.push(`Tokens and cost: ${t.tokens} (no conductor session found).`);
  } else {
    const rows = [...tokenRows('conductor', t.tokens.conductor.cost), ...tokenRows('workers', t.tokens.workers.cost)];
    if (rows.length) out.push(...table(TOKEN_HEAD, rows), '');
    const total = t.tokens.all.cost;
    out.push(`Total estimated cost: ${money(total.total)}`);
    if (total.unknown.length) {
      out.push('', `The total leaves out the tokens of unknown models: ${total.unknown.join(', ')}. Their cost is shown as unknown.`);
    }
  }
  out.push('');

  const withUsage = all.filter((r) => r.cost && r.cost.models && Object.keys(r.cost.models).length);
  if (withUsage.length) {
    out.push('## Tokens per story', '');
    const rows = [];
    for (const r of withUsage) rows.push(...tokenRows(r.id, r.cost));
    out.push(...table(['Story', ...TOKEN_HEAD.slice(1)], rows), '');
  }

  const m = report.missing || {};
  if (m.noSessions || (m.stories && m.stories.length) || (m.subagents && m.subagents.length)) {
    out.push('## Missing data', '');
    if (m.noSessions) out.push('- No conductor session was found. Numbers that need transcripts show `missing`.');
    if (m.stories && m.stories.length) out.push(`- Done stories without a worker transcript: ${m.stories.join(', ')}.`);
    if (m.subagents && m.subagents.length) out.push(`- Sessions whose subagents folder is missing: ${m.subagents.join(', ')}.`);
    out.push('', 'Claude Code deletes transcripts after `cleanupPeriodDays` (30 days by default). State, done count and the fix-story floor still come from `tasks.md` and git.', '');
  }

  return `${out.join('\n').replace(/\n+$/, '')}\n`;
}

module.exports = { render, MISSING };
