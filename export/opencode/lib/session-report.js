'use strict';
// /bobbin:report of OpenCode. Reads the sessions of the repository through the session API, turns
// them into the records that the shared report reads from Claude Code, and answers in the session
// without a model step. It reads no Claude transcript and no OpenCode database. Behavior: the
// requirement "OpenCode session reports".
const fs = require('fs');
const path = require('path');
const R = require('../generated/lib/report.js');
const {render, renderAll} = require('../generated/lib/report-markdown.js');
const {shellItem} = require('../generated/lib/context-use.js');
const {mainCheckout} = require('../generated/lib/git.js');
const {normalizePath} = require('../generated/lib/paths.js');
const {ALIASES} = require('../generated/lib/models.js');
const {checkConfig} = require('./config.js');

const ROOT = path.join(__dirname, '..');
const WORKER = 'bobbin:bobbin-worker';
const PAGE = 100;
// The rank of the role that a worker brief records, for the escalation of the shared report.
const ROLE_RANKS = {worker: 0, fixer: 0, escalator: 1};
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

const TEXTS = {
  contextAdvice: 'Turn off plugins and MCP servers that this run does not need in your OpenCode configuration, then start a new session for the next run.',
  cleanupNote: 'The report reads only the sessions that OpenCode still returns. State, done count and the fix-story floor still come from `tasks.md` and git.',
};

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// --- messages ---------------------------------------------------------------------------------

// Milliseconds, or null.
const stamp = (value) => {
  if (value === undefined || value === null) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
};
const created = (message) => stamp(message.time?.created);
const iso = (ms) => (ms === null ? null : new Date(ms).toISOString());

const textOf = (parts) => (parts ?? []).filter((p) => p.type === 'text').map((p) => p.text).join('\n');
const messageText = (m) => (m.type === 'assistant' ? textOf(m.content) : typeof m.text === 'string' ? m.text : '');
const toolsOf = (m) => (m.type === 'assistant' ? (m.content ?? []).filter((p) => p.type === 'tool') : []);
const commandOf = (tool) => (tool.name === 'shell' && typeof tool.state?.input?.command === 'string'
  ? tool.state.input.command : '');
// The notification of a background shell command or subagent.
const isNotice = (m) => m.type === 'synthetic'
  && (['shell', 'subagent', 'codemode'].includes(m.metadata?.source) || messageText(m).startsWith('<background-result'));

const reference = (model) => {
  if (!model?.providerID || !model?.id) return null;
  const variant = model.variant && model.variant !== 'default' ? `#${model.variant}` : '';
  return `${model.providerID}/${model.id}${variant}`;
};

// The names of the context table that both hosts use; any other tool keeps its own name.
const TOOL_NAMES = new Map([
  ['read', 'read'], ['grep', 'search'], ['glob', 'search'], ['edit', 'edit'], ['patch', 'edit'],
  ['write', 'write'], ['subagent', 'start worker'], ['question', 'question'],
]);

const toolName = (tool) => (tool.name === 'shell' ? shellItem(commandOf(tool)) : TOOL_NAMES.get(tool.name) ?? tool.name);

// One { tool, path, chars, at, failed } of a finished tool call. A patch has no path field.
function resultOf(tool, at) {
  const {status, input, content, error} = tool.state;
  return {
    tool: toolName(tool),
    path: tool.name !== 'patch' && typeof input?.path === 'string' ? input.path : null,
    chars: (textOf(content) || error?.message || '').length,
    at,
    failed: status === 'error',
  };
}

// { start, end, usage, context, compacted, contexts, resets, results } of one session. A count that no
// message records stays out. contexts, resets and results are the neutral records of context-use.js.
function summarize(messages) {
  const usage = {};
  const context = {calls: 0, min: null, sum: 0};
  const stamps = [];
  const contexts = []; // the context of each model call, in order
  const resets = []; // the indexes in contexts at which a compaction happened
  const results = new Map(); // call ID -> result
  for (const m of messages) {
    if (m.type === 'compaction') resets.push(contexts.length);
    for (const t of [created(m), stamp(m.time?.completed)]) if (t !== null) stamps.push(t);
    if (m.type === 'assistant' && m.tokens && m.model) {
      const {input, output, reasoning, cache} = m.tokens;
      const counts = {input, output, reasoning, cacheWrite: cache?.write, cacheRead: cache?.read};
      const into = usage[`${m.model.providerID}/${m.model.id}`] ??= {};
      for (const [key, n] of Object.entries(counts)) {
        if (typeof n === 'number') into[key] = (into[key] ?? 0) + n;
      }
      const prompt = [input, cache?.read, cache?.write].filter((n) => typeof n === 'number');
      if (prompt.length) {
        const size = prompt.reduce((x, y) => x + y, 0);
        context.calls++;
        context.sum += size;
        context.min = context.min === null ? size : Math.min(context.min, size);
        contexts.push(size);
      }
    }
    // The tool calls of a message follow its own model call, so their results come after it.
    for (const tool of toolsOf(m)) {
      const finished = tool.state?.status === 'completed' || tool.state?.status === 'error';
      if (finished && !results.has(tool.id)) results.set(tool.id, resultOf(tool, contexts.length));
    }
  }
  return {
    start: iso(stamps.length ? Math.min(...stamps) : null),
    end: iso(stamps.length ? Math.max(...stamps) : null),
    usage,
    context,
    compacted: resets.length > 0,
    contexts,
    resets,
    results: [...results.values()],
  };
}

// --- finding conductor sessions ----------------------------------------------------------------

// Matches the text that a Bobbin command puts into its session: the line of the prompt file that holds
// the arguments, or the typed command.
function commandPattern(root, name) {
  const lines = fs.readFileSync(path.join(root, 'commands', `${name}.md`), 'utf8').split(/\r?\n/);
  const line = lines.find((l) => l.includes('$ARGUMENTS'));
  const forms = [`^\\s*/bobbin:${name}[ \\t]+([^\\n]*)`];
  if (line) {
    const [before, after] = line.split('$ARGUMENTS').map((part) => escapeRe(part).replace(/\\\{\\\{BOBBIN_ROOT\\\}\\\}/g, '.*'));
    forms.push(`${before}([^\\n]*?)${after}`);
  }
  return forms.map((form) => new RegExp(form, 'm'));
}

function namesChange(message, patterns, change) {
  if (message.type !== 'user') return false;
  const text = messageText(message);
  return patterns.some((p) => p.exec(text)?.[1].trim().split(/\s+/)[0] === change);
}

const loadsConductor = (m) => (m.type === 'skill' && /(^|:)conductor$/.test(m.skill ?? m.name ?? ''))
  || toolsOf(m).some((t) => t.name === 'skill' && /(^|:)conductor$/.test(t.state?.input?.id ?? ''));

// Index of the first message that shows a run of the change, or -1. /bobbin:go counts only when the
// session also loaded the conductor; the start call of the epic script counts on its own.
function matchIndex(messages, change, patterns) {
  const starts = new RegExp(`\\bepic\\.js["']?\\s+start\\s+["']?${escapeRe(change)}(?![A-Za-z0-9._-])`);
  const conducted = messages.some(loadsConductor);
  return messages.findIndex((m) => namesChange(m, patterns.run, change)
    || (conducted && namesChange(m, patterns.go, change))
    || toolsOf(m).some((t) => starts.test(commandOf(t))));
}

// --- workers ----------------------------------------------------------------------------------

const ofChange = (id, change) => id === change || id.startsWith(`${change}.`);
const storyLines = (text) => [...String(text).matchAll(/^STORY: (\S+)[ \t]*\r?$/gm)].map((m) => m[1]);

// The weakest alias that maps to the model, or null.
function aliasOf(model, mapped) {
  return ALIASES.find((alias) => {
    const entry = mapped[alias];
    return entry && entry.provider === model?.providerID && entry.model === model?.id
      && (entry.variant ?? 'default') === (model.variant ?? 'default');
  }) ?? null;
}

// The rank of the last MODEL_ROLE line of the brief: the conductor appends it. Null in old sessions.
function roleRank(brief) {
  const role = [...brief.matchAll(/^MODEL_ROLE: (worker|escalator|fixer)[ \t]*\r?$/gm)].pop()?.[1];
  return role ? ROLE_RANKS[role] : null;
}

// change null takes the story of any change.
function workerRecord(info, messages, change, mapped) {
  const brief = messageText(messages.find((m) => m.type === 'user' || m.type === 'synthetic') ?? {});
  const final = messageText(messages.findLast((m) => m.type === 'assistant' && textOf(m.content).trim()) ?? {type: 'none'});
  // `STORY: <story-id>` is the template of the result block, not a story.
  const wanted = change === null ? (s) => !s.startsWith('<') : (s) => ofChange(s, change);
  const fromFinal = storyLines(final);
  const story = storyLines(brief).find(wanted)
    ?? fromFinal.filter(wanted).pop() ?? (change === null ? null : fromFinal.pop()) ?? null;
  const model = messages.find((m) => m.type === 'assistant' && m.model)?.model ?? info.model;
  const modelRank = roleRank(brief);
  return {
    id: info.id,
    story,
    result: [...final.matchAll(/^RESULT:\s*(done|failed|blocked)\b/gm)].pop()?.[1] ?? 'none',
    gateBlocks: messages.filter((m) => m.type === 'user' && messageText(m).startsWith('verify-gate (failed check')).length,
    model: aliasOf(model, mapped),
    modelRef: reference(model),
    ...(modelRank === null ? {} : {modelRank}),
    dir: info.location?.directory,
    ...summarize(messages),
  };
}

// --- conductor --------------------------------------------------------------------------------

// The form of a tier.js call. The conductor quotes the script path, so a quote may follow the name.
const TIER_CALL = /\btier\.js["']?\s+(?:\S+\s+)*?(full|component|land)\b/;

// Intervals [a, b] in milliseconds: sorted and disjoint, and the first list without the second.
function union(list) {
  const out = [];
  for (const [a, b] of list.filter(([a, b]) => a !== null && b !== null && b > a).sort((p, q) => p[0] - q[0])) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

function subtract(a, b) {
  const out = [];
  for (const [start, end] of a) {
    let from = start;
    for (const [x, y] of b) {
      if (y <= from || x >= end) continue;
      if (x > from) out.push([from, x]);
      from = Math.max(from, y);
      if (from >= end) break;
    }
    if (from < end) out.push([from, end]);
  }
  return out;
}

const length = (list) => list.reduce((n, [a, b]) => n + (b - a), 0);

// The shell calls of the epic and tier scripts, the questions and the script results.
function conductorRecord(messages, change) {
  const questions = new Map(); // call id -> [asked, answered]
  const fixes = new Set();
  const runs = []; // every epic.js or tier.js call of the change
  const background = new Map(); // shell ID -> run that still waits for its notification
  const tierResults = [];
  const landed = []; // { form, ms } per check inside a landing call
  const tierRuns = [];
  const landings = new Set();

  // One JSON line per script call; reading an output twice counts a landing once.
  const read = (output) => {
    for (const line of output.split(/\r?\n/)) {
      const text = line.trim();
      if (!text.startsWith('{')) continue;
      let o;
      try {
        o = JSON.parse(text);
      } catch {
        continue;
      }
      if (o?.landing === true) {
        if ((o.change && o.change !== change) || landings.has(text)) continue;
        landings.add(text);
        for (const form of ['component', 'full']) {
          const result = o[form];
          if (!result || typeof result !== 'object') continue;
          tierResults.push({
            tier: form,
            story: o.story ?? null,
            flaky: Array.isArray(result.flaky) ? result.flaky : []
          });
          landed.push({form, ms: Number.isFinite(result.ms) ? result.ms : 0});
          // The exit code of the land call may come from tier 2, so the full run is its own outcome.
          if (form === 'full') tierRuns.push({form, story: null, exitCode: result.ok ? 0 : 1});
        }
      } else if (o && 'tier' in o && 'steps' in o) {
        tierResults.push({tier: o.tier, story: o.story ?? null, flaky: Array.isArray(o.flaky) ? o.flaky : []});
      }
    }
  };

  const finish = (run, end, exitCode) => {
    run.end = end;
    run.exitCode = exitCode;
    if (run.tier) tierRuns.push({form: run.tier, story: run.story, exitCode});
  };

  for (const m of messages) {
    for (const tool of toolsOf(m)) {
      const at = stamp(tool.time?.created) ?? created(m);
      const done = stamp(tool.time?.completed);
      if (tool.name === 'question') {
        questions.set(tool.id, [stamp(tool.time?.ran) ?? at, done]);
        continue;
      }
      const command = commandOf(tool);
      const script = command.includes('epic.js') || command.includes('tier.js');
      if (!script) continue;
      if (command.includes('epic.js')) {
        const re = new RegExp(`prepare\\s+["']?(${escapeRe(change)}\\.fix-\\d+)\\b`, 'g');
        for (const match of command.matchAll(re)) fixes.add(match[1]);
      }
      const {status, metadata, content, input} = tool.state;
      const form = TIER_CALL.exec(command);
      const story = form ? new RegExp(`\\b${escapeRe(change)}\\.[A-Za-z0-9_-]+`).exec(command)?.[0] ?? null : null;
      const run = {
        at,
        end: null,
        exitCode: null,
        tier: form?.[1] ?? null,
        story,
        mine: command.includes(change),
        bg: false
      };
      runs.push(run);
      const output = textOf(content);
      read(output);
      if (input.background === true || metadata?.status === 'running') {
        run.bg = true;
        if (metadata?.shellID) background.set(metadata.shellID, run);
      } else if (status === 'completed' || status === 'error') {
        const exit = metadata?.exit ?? Number(/exit(?:ed with)? code:?\s*(\d+)/i.exec(output)?.[1] ?? 0);
        finish(run, done, status === 'error' ? 1 : exit);
      }
    }
    if (isNotice(m)) {
      const run = background.get(m.metadata?.shellID);
      if (!run) continue;
      background.delete(m.metadata.shellID);
      read(messageText(m));
      finish(run, created(m), m.metadata.exit ?? (m.metadata.state === 'completed' ? 0 : 1));
    }
  }

  return {
    record: {questions: questions.size, fixPrepares: [...fixes], tierRuns, tierResults},
    runs,
    asked: [...questions.values()],
    landed,
  };
}

// Run interval, waits for the human and the split of the active time, as for a Claude Code session.
function timing(messages, from, workers, {runs, asked, landed}) {
  const runStart = messages.slice(from).map(created).find((t) => t !== null) ?? null;
  if (runStart === null) return {runStart: null, runEnd: null, waits: [], waitMs: 0};

  const gaps = []; // the session was idle until a prompt of the human
  const turns = []; // conductor work set off by a notification
  let pending = null;
  let working = null;
  for (const m of messages) {
    const stopped = m.type === 'idle' ? created(m)
      : m.type === 'assistant' && m.finish === 'stop' ? stamp(m.time?.completed) : null;
    if (stopped !== null) {
      if (working !== null) turns.push([working, stopped]);
      working = null;
      pending ??= stopped;
    } else if (pending !== null && m.type === 'user') {
      gaps.push([pending, created(m)]);
      pending = null;
      working = null;
    } else if (pending !== null && isNotice(m)) {
      working ??= created(m);
    }
  }

  const spans = workers.map((w) => [stamp(w.start), stamp(w.end)]);
  const mine = runs.filter((r) => r.mine);
  const runEnd = Math.max(runStart, ...mine.flatMap((r) => [r.at, r.end]), ...spans.map(([, b]) => b));
  const clip = (list) => union(list.map(([a, b]) => (a === null || b === null
    ? [null, null] : [Math.max(a, runStart), Math.min(b, runEnd)])));
  const questions = clip(asked);
  const hard = [...spans, ...mine.filter((r) => r.bg).map((r) => [r.at, r.end])];
  // An open question is never conductor work.
  const busy = union([...hard, ...subtract(union(turns), questions)]);
  const waits = subtract(union([...questions, ...clip(gaps)]), busy);

  const checks = mine.filter((r) => r.tier && r.at !== null && r.end !== null);
  const building = subtract(clip(spans), waits);
  const checking = subtract(subtract(clip(checks.map((r) => [r.at, r.end])), building), waits);
  const summary = (form) => {
    const times = checks.filter((r) => r.tier === form).map((r) => r.end - r.at)
      .concat(landed.filter((c) => c.form === form).map((c) => c.ms));
    return {runs: times.length, ms: times.reduce((n, x) => n + x, 0), longestMs: Math.max(0, ...times)};
  };
  const active = length(subtract([[runStart, runEnd]], waits));
  return {
    runStart: iso(runStart),
    runEnd: iso(runEnd),
    waits,
    waitMs: length(waits),
    split: {
      buildingMs: length(building),
      checkingMs: length(checking),
      conductorMs: Math.max(0, active - length(building) - length(checking)),
      component: summary('component'),
      full: summary('full'),
    },
  };
}

// --- sessions ---------------------------------------------------------------------------------

async function listSessions(ctx) {
  const all = new Map();
  const seen = new Set();
  let cursor;
  do {
    seen.add(cursor);
    const page = await ctx.session.list(cursor ? {limit: PAGE, cursor} : {limit: PAGE});
    for (const info of page.data) all.set(info.id, info);
    cursor = page.data.length ? page.cursor?.next : undefined;
  } while (cursor && !seen.has(cursor));
  return [...all.values()];
}

function inside(directory, main) {
  if (!directory) return false;
  const fold = (p) => (process.platform === 'win32' ? normalizePath(p).toLowerCase() : normalizePath(p));
  return fold(directory) === fold(main) || fold(directory).startsWith(`${fold(main)}/`);
}

// The sessions of this repository, and a reader of their messages that records what it cannot read.
async function repositorySessions(ctx, main) {
  const sessions = (await listSessions(ctx)).filter((s) => inside(s.location?.directory, main));
  const unread = [];
  const messagesOf = async (info) => {
    try {
      return await ctx.session.context({sessionID: info.id});
    } catch {
      unread.push(info.id);
      return null;
    }
  };
  return {sessions, unread, messagesOf};
}

const byStart = (a, b) => String(a.start).localeCompare(String(b.start));
const isWorkerOf = (parent) => (s) => s.parentID === parent.id && s.agent === WORKER;

async function workersOf(sessions, parent, messagesOf, change, mapped) {
  const workers = [];
  for (const child of sessions.filter(isWorkerOf(parent))) {
    const theirs = await messagesOf(child);
    if (theirs) workers.push(workerRecord(child, theirs, change, mapped));
  }
  return workers.sort(byStart);
}

// The conductor sessions of the change in this repository, with their worker records.
async function readRuns(ctx, main, change, {root = ROOT} = {}) {
  const {sessions, unread, messagesOf} = await repositorySessions(ctx, main);
  const config = checkConfig(main);
  const mapped = config.ok ? config.config.opencode.models : {};
  const patterns = {run: commandPattern(root, 'run'), go: commandPattern(root, 'go')};

  const found = [];
  for (const info of sessions) {
    if (info.agent === WORKER) continue;
    const messages = await messagesOf(info);
    if (!messages) continue;
    const from = matchIndex(messages, change, patterns);
    if (from < 0) continue;

    const workers = await workersOf(sessions, info, messagesOf, change, mapped);
    const conducted = conductorRecord(messages, change);
    const mine = workers.filter((w) => !w.story || ofChange(w.story, change));
    found.push({
      id: info.id,
      dir: info.location.directory,
      ...summarize(messages),
      ...conducted.record,
      workers,
      subagentsMissing: false,
      ...timing(messages, from, mine, conducted),
    });
  }
  found.sort(byStart);
  return {sessions: found, unread};
}

// Every session of this repository with a Bobbin worker as a child session, of any change. It reads
// the messages of no other session.
async function readAllRuns(ctx, main) {
  const {sessions, unread, messagesOf} = await repositorySessions(ctx, main);
  const found = [];
  for (const info of sessions) {
    if (info.agent === WORKER || !sessions.some(isWorkerOf(info))) continue;
    const messages = await messagesOf(info) ?? [];
    const workers = await workersOf(sessions, info, messagesOf, null, {});
    if (!workers.length) continue;
    found.push({id: info.id, dir: info.location.directory, ...summarize(messages), workers});
  }
  found.sort(byStart);
  return {sessions: found, unread};
}

// --- the command ------------------------------------------------------------------------------

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// What a reader of the numbers must know about the sessions behind them.
function sessionNotes(sessions, unread) {
  let notes = '';
  const compacted = sessions.flatMap((s) => [s, ...s.workers]).filter((s) => s.compacted).map((s) => s.id);
  if (compacted.length) {
    notes += `\nCompacted sessions: ${compacted.join(', ')}. What happened before a compaction is not counted.\n`;
  }
  if (unread.length) notes += `\nSessions that OpenCode could not return: ${unread.join(', ')}.\n`;
  return notes;
}

async function reportAll(ctx, directory) {
  const main = mainCheckout(directory);
  const {sessions, unread} = await readAllRuns(ctx, main);
  return renderAll(R.computeAll({main, platform: process.platform, sessions})) + sessionNotes(sessions, unread);
}

// The report, or the list of known changes; with all, what fills the context over all runs. With --save it writes the file that the Claude Code report
// script writes. Throws on bad arguments and on any error.
async function report(ctx, directory, {change, save, all}, options) {
  if (all ? change !== undefined : change === undefined) throw new Error('give either a change or all');
  if (all && save) throw new Error('save works only with a change, not with all');
  if (all) return reportAll(ctx, directory);
  if (!NAME.test(change)) throw new Error(`"${change}" is not a change name`);
  const main = mainCheckout(directory);
  const {sessions, unread} = await readRuns(ctx, main, change, options);
  const data = R.collect(main, change, {
    projectDir: () => ({dir: 'opencode', tried: 'opencode'}),
    findRuns: () => sessions,
  });
  if (!data.known) {
    const list = data.changes.length ? data.changes.map((c) => `- ${c}`).join('\n') : '(none)';
    return `Unknown change "${change}". Known changes in openspec/changes/:\n${list}\n`;
  }

  const text = render(R.compute(data), TEXTS) + sessionNotes(sessions, unread);
  if (!save) return text;

  const file = `openspec/changes/${change}/bobbin-report.md`;
  if (!fs.existsSync(path.join(main, path.dirname(file)))) {
    throw new Error(`cannot save: openspec/changes/${change} does not exist in the main checkout`);
  }
  fs.writeFileSync(path.join(main, file), `Saved on ${today()}\n\n${text}`);
  return `${text}\nSaved to ${file}. Commit that file with the change.\n`;
}

const REPORT_CALLS = ['list', 'get', 'context'];

// Registers bobbin.host.report; the model sees it as bobbin_host_report. /bobbin:report and /bobbin:go
// call it. The command does not answer by itself: a synthetic message without a model step stays
// invisible in clients such as an IDE. On a host without the session calls there is no tool.
async function registerReport(ctx, options) {
  if (!ctx.tool?.transform || !REPORT_CALLS.every((call) => typeof ctx.session?.[call] === 'function')) return;
  await ctx.tool.transform((draft) => {
    draft.add({
      name: 'report',
      options: {namespace: 'bobbin.host', codemode: false},
      description: 'Bobbin run report of one OpenSpec change: attempts, models, tokens and time. '
        + 'With all instead of a change: what fills the context over all runs. Give exactly one of the two. '
        + 'Call it when a Bobbin command says so. With save it writes bobbin-report.md into the change folder.',
      input: {
        type: 'object',
        properties: {
          change: {type: 'string', description: 'The name of the change'},
          save: {type: 'boolean', description: 'Also save the report in the change folder. Not with all'},
          all: {type: 'boolean', description: 'What fills the context over all runs. Not with change'},
        },
        additionalProperties: false,
      },
      execute: async ({change, save, all}) => {
        try {
          return {content: await report(ctx, ctx.location.directory, {change, save, all}, options)};
        } catch (err) {
          return {content: `Bobbin report failed: ${err?.message ?? err}\n`};
        }
      },
    });
  });
}

module.exports = {registerReport, readRuns, report};
