'use strict';
// Finds and reads Claude Code transcripts of a change's conductor sessions and their workers.
// Read-only. Takes only the few fields it needs and skips what it does not know.

const fs = require('fs');
const path = require('path');
const {claudeDir} = require('./claude-dir.js');
const {shellItem} = require('./context-use.js');

const WORKER_TYPE = 'bobbin:bobbin-worker';

// ~/.claude/projects, or $CLAUDE_CONFIG_DIR/projects.
function projectsDir(env = process.env) {
  return path.join(claudeDir({env}), 'projects');
}

// Every character that is not a letter or digit becomes '-'.
function slug(folder) {
  return String(folder).replace(/[^A-Za-z0-9]/g, '-');
}

// { dir, tried }: dir is the project folder or null; tried is the path that was looked for.
function projectDir(main, {env = process.env, platform = process.platform} = {}) {
  const root = projectsDir(env);
  const name = slug(main);
  const tried = path.join(root, name);
  let names = [];
  try {
    names = fs.readdirSync(root);
  } catch {
    names = [];
  }
  if (names.includes(name)) return {dir: tried, tried};
  if (platform === 'win32') {
    const hit = names.find((n) => n.toLowerCase() === name.toLowerCase());
    if (hit) return {dir: path.join(root, hit), tried};
  }
  return {dir: null, tried};
}

function readEntries(file) {
  const out = [];
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return out;
  }
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const obj = JSON.parse(line);
      if (obj && typeof obj === 'object') out.push(obj);
    } catch { /* half-written or bad line */
    }
  }
  return out;
}

function blocks(entry) {
  const c = entry && entry.message && entry.message.content;
  return Array.isArray(c) ? c : [];
}

function blockText(b) {
  if (typeof b === 'string') return b;
  if (!b) return '';
  if (typeof b.text === 'string') return b.text;
  if (typeof b.content === 'string') return b.content;
  if (Array.isArray(b.content)) return b.content.map(blockText).join('\n');
  return '';
}

// Text of a user or assistant message (text blocks only, tool results excluded).
function messageText(entry) {
  const c = entry && entry.message && entry.message.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.filter((b) => b && b.type === 'text').map(blockText).join('\n');
  return '';
}

// One { model, usage } per model call: a response can be stored as several lines, the last one counts.
function callUsages(entries) {
  const last = new Map(); // message.id -> { model, usage }
  let anon = 0;
  for (const e of entries) {
    if (e.type !== 'assistant' || !e.message) continue;
    const {model, usage} = e.message;
    if (!usage || !model || model === '<synthetic>') continue;
    const id = e.message.id || `anon-${anon++}`;
    last.set(id, {model, usage});
  }
  return [...last.values()];
}

function sumUsage(calls) {
  const total = {};
  for (const {model, usage} of calls) {
    const t = total[model] || (total[model] = {
      input: 0,
      output: 0,
      cacheWrite5m: 0,
      cacheWrite1h: 0,
      cacheRead: 0
    });
    const cc = usage.cache_creation;
    t.input += usage.input_tokens || 0;
    t.output += usage.output_tokens || 0;
    if (cc && typeof cc === 'object') {
      t.cacheWrite5m += cc.ephemeral_5m_input_tokens || 0;
      t.cacheWrite1h += cc.ephemeral_1h_input_tokens || 0;
    } else {
      t.cacheWrite5m += usage.cache_creation_input_tokens || 0;
    }
    t.cacheRead += usage.cache_read_input_tokens || 0;
  }
  return total;
}

// The context of a call is its prompt size: input plus cache writes plus cache reads.
const promptSize = (usage) =>
  (usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0) + (usage.cache_read_input_tokens || 0);

// min is null without a call.
function contextSize(calls) {
  let min = null;
  let sum = 0;
  for (const {usage} of calls) {
    const n = promptSize(usage);
    min = min === null ? n : Math.min(min, n);
    sum += n;
  }
  return {calls: calls.length, min, sum};
}

// The names of the context table that both hosts use; any other tool keeps its own name.
const TOOL_NAMES = new Map([
  ['Read', 'read'], ['Grep', 'search'], ['Glob', 'search'], ['Edit', 'edit'], ['Write', 'write'],
  ['Agent', 'start worker'], ['AskUserQuestion', 'question'],
]);

function toolName(name, input) {
  if (name === 'Bash' || name === 'PowerShell') return shellItem(input && input.command);
  return TOOL_NAMES.get(name) || name;
}

// The neutral records of context-use.js: { contexts, resets, results }. contexts holds the context
// of each model call in order, resets the indexes in contexts at which a compaction happened, and
// results one { tool, path, chars, at, failed } per call ID, where at is the number of model calls
// before the result.
function contextData(entries) {
  const contexts = new Map(); // message.id -> context, as in callUsages
  const resets = [];
  const uses = new Map(); // tool_use id -> { tool, path }
  const results = new Map(); // tool_use id -> result
  let anon = 0;
  for (const e of entries) {
    if (e.type === 'system' && e.subtype === 'compact_boundary') {
      resets.push(contexts.size);
    } else if (e.type === 'assistant' && e.message) {
      const {id, model, usage} = e.message;
      if (usage && model && model !== '<synthetic>') contexts.set(id || `anon-${anon++}`, promptSize(usage));
      for (const b of blocks(e)) {
        if (!b || b.type !== 'tool_use' || !b.id || typeof b.name !== 'string') continue;
        const path = b.input && typeof b.input.file_path === 'string' ? b.input.file_path : null;
        uses.set(b.id, {tool: toolName(b.name, b.input), path});
      }
    } else if (e.type === 'user') {
      for (const b of blocks(e)) {
        if (!b || b.type !== 'tool_result') continue;
        const use = uses.get(b.tool_use_id);
        if (!use || results.has(b.tool_use_id)) continue;
        results.set(b.tool_use_id, {
          ...use, chars: toolResultText(b).length, at: contexts.size, failed: !!b.is_error,
        });
      }
    }
  }
  return {contexts: [...contexts.values()], resets, results: [...results.values()]};
}

function summarize(entries) {
  const stamps = entries.map((e) => e.timestamp).filter((t) => typeof t === 'string');
  const calls = callUsages(entries);
  return {
    start: stamps.length ? stamps[0] : null,
    end: stamps.length ? stamps[stamps.length - 1] : null,
    usage: sumUsage(calls),
    context: contextSize(calls),
    ...contextData(entries),
  };
}

// { start, end, usage, context, contexts, resets, results } where usage maps full model ID to token
// counts, context is { calls, min, sum } and the rest is as in contextData.
function readTranscript(file) {
  return summarize(readEntries(file));
}

function firstWord(s) {
  const m = /^\s*(\S+)/.exec(s || '');
  return m ? m[1] : '';
}

// Index of the first line that matches the change, or -1.
function matchIndex(entries, change) {
  const slash = new RegExp(`^\\s*/bobbin:run\\s+${escapeRe(change)}(\\s|$)`);
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.type === 'queue-operation' && typeof e.content === 'string' && slash.test(e.content)) return i;
    if (e.type === 'user') {
      const t = messageText(e);
      if (slash.test(t)) return i;
      if (t.includes('<command-name>/bobbin:run</command-name>')) {
        const m = /<command-args>([\s\S]*?)<\/command-args>/.exec(t);
        if (m && firstWord(m[1]) === change) return i;
      }
    }
    if (e.type === 'assistant') {
      for (const b of blocks(e)) {
        if (b && b.type === 'tool_use' && b.name === 'Skill' && b.input
          && (b.input.skill === 'bobbin:conductor' || b.input.skill === 'conductor')
          && firstWord(b.input.args) === change) return i;
      }
    }
  }
  return -1;
}

function matchesChange(entries, change) {
  return matchIndex(entries, change) >= 0;
}

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Whether a story ID is of the change: the change name itself (a single story without a key) or
// `<change>.<key>`.
const ofChange = (id, change) => id === change || id.startsWith(`${change}.`);

function storyLines(text) {
  const out = [];
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^STORY: (\S+)\s*$/.exec(line);
    if (m) out.push(m[1]);
  }
  return out;
}

function lastAssistantText(entries) {
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e.type !== 'assistant') continue;
    const parts = [messageText(e)];
    for (const b of blocks(e)) {
      if (b && b.type === 'tool_use' && b.name === 'SubagentHandback') parts.push(...inputStrings(b.input));
    }
    const t = parts.filter(Boolean).join('\n');
    if (t.trim()) return t;
  }
  return '';
}

// Every string value of a tool input, nested values included.
function inputStrings(v) {
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(inputStrings);
  if (v && typeof v === 'object') return Object.values(v).flatMap(inputStrings);
  return [];
}

// change null takes the story of any change.
function workerRecord(entries, change, meta, file) {
  const sum = summarize(entries);
  const briefEntry = entries.find((e) => e.type === 'user');
  // Lines copied in before the brief (queued_command attachments) are not part of the attempt.
  if (briefEntry && typeof briefEntry.timestamp === 'string') sum.start = briefEntry.timestamp;
  const brief = messageText(briefEntry);
  // `STORY: <story-id>` is the template of the result block, not a story.
  const wanted = change === null ? (s) => !s.startsWith('<') : (s) => ofChange(s, change);
  let story = storyLines(brief).find(wanted) || null;
  const finalText = lastAssistantText(entries);
  if (!story) {
    const fromFinal = storyLines(finalText);
    story = fromFinal.filter(wanted).pop() || (change === null ? null : fromFinal.pop()) || null;
  }
  let result = 'none';
  const rm = [...finalText.matchAll(/^RESULT:\s*(done|failed|blocked)\b/gm)].pop();
  if (rm) result = rm[1];
  let gateBlocks = 0;
  for (const e of entries) {
    if (e.type !== 'user') continue;
    const t = messageText(e);
    if (t.startsWith('Stop hook feedback:') && t.includes('verify-gate (failed check')) gateBlocks++;
  }
  let model = meta && typeof meta.model === 'string' ? meta.model : null;
  if (!model) {
    const ids = Object.keys(sum.usage);
    // The alias is a whole word in the model ID; the weakest match wins.
    const hit = require('./models.js').ALIASES.find((a) => {
      const re = new RegExp(`(^|[^a-z0-9])${a}([^a-z0-9]|$)`, 'i');
      return ids.some((id) => re.test(id));
    });
    model = hit || null;
  }
  return {file, story, result, gateBlocks, model, ...sum};
}

function toolResultText(b) {
  return blockText(b);
}

// The form of a tier.js call. The conductor quotes the script path, so a quote may follow the name.
const TIER_CALL = /\btier\.js["']?\s+(?:\S+\s+)*?(full|component|land)\b/;

// The tier and full-suite results inside one landing JSON (`tier.js land`).
function landingChecks(landing) {
  return ['component', 'full']
    .map((form) => ({form, result: landing[form]}))
    .filter((c) => c.result && typeof c.result === 'object');
}

function conductorRecord(entries, change) {
  const questionIds = new Set();
  const fixes = [];
  const runs = [];
  const runById = new Map();
  const results = new Map(); // tool_use_id -> { text, isError }
  const notes = new Map(); // tool_use_id -> { status, exitCode }
  const tierResults = [];
  const landedChecks = []; // { form, ms } per check inside a landing call
  const landings = new Set(); // landing JSON lines seen: reading an output twice counts once
  let anon = 0;

  for (const e of entries) {
    if (e.type === 'assistant') {
      for (const b of blocks(e)) {
        if (!b || b.type !== 'tool_use') continue;
        const id = b.id || `anon-${anon++}`;
        if (b.name === 'AskUserQuestion') questionIds.add(id);
        if (b.name === 'Bash' && b.input && typeof b.input.command === 'string') {
          const cmd = b.input.command;
          if (cmd.includes('epic.js')) {
            const re = new RegExp(`prepare\\s+(${escapeRe(change)}\\.fix-\\d+)\\b`, 'g');
            for (const m of cmd.matchAll(re)) if (!fixes.includes(m[1])) fixes.push(m[1]);
          }
          if (cmd.includes('tier.js')) {
            const fm = TIER_CALL.exec(cmd);
            if (fm && !runById.has(id)) {
              const run = {id, form: fm[1], story: null, exitCode: null};
              if (fm[1] === 'land') {
                const after = /^\s+["']?([^\s"']+)/.exec(cmd.slice(fm.index + fm[0].length));
                if (after) run.story = after[1];
              } else if (fm[1] === 'component') {
                const sm = new RegExp(`\\b(${escapeRe(change)}\\.[A-Za-z0-9_-]+)`).exec(cmd);
                if (sm) run.story = sm[1];
                else {
                  const after = /\bcomponent\s+(\S+)/.exec(cmd);
                  if (after) run.story = after[1];
                }
              }
              runs.push(run);
              runById.set(id, run);
            }
          }
        }
      }
    } else if (e.type === 'user') {
      for (const b of blocks(e)) {
        if (b && b.type === 'tool_result') {
          const text = toolResultText(b);
          if (b.tool_use_id) results.set(b.tool_use_id, {text, isError: !!b.is_error});
          for (const line of text.split(/\r?\n/)) {
            const t = line.trim();
            if (!t.startsWith('{')) continue;
            try {
              const o = JSON.parse(t);
              if (o && o.landing === true) {
                if ((o.change && o.change !== change) || landings.has(t)) continue;
                landings.add(t);
                for (const {form, result} of landingChecks(o)) {
                  tierResults.push({
                    tier: form,
                    story: o.story || null,
                    flaky: Array.isArray(result.flaky) ? result.flaky : []
                  });
                  landedChecks.push({form, ms: Number.isFinite(result.ms) ? result.ms : 0});
                  // A full-run outcome of its own, placed where the result is read: the exit
                  // code of the land call may come from tier 2.
                  if (form === 'full') runs.push({form, story: null, exitCode: result.ok ? 0 : 1});
                }
              } else if (o && typeof o === 'object' && 'tier' in o && 'steps' in o) {
                tierResults.push({
                  tier: o.tier,
                  story: o.story || null,
                  flaky: Array.isArray(o.flaky) ? o.flaky : []
                });
              }
            } catch { /* not json */
            }
          }
        }
      }
      const t = messageText(e);
      if (t.includes('<task-notification>')) {
        const idm = /<tool-use-id>([\s\S]*?)<\/tool-use-id>/.exec(t);
        if (idm) {
          const status = (/<status>([\s\S]*?)<\/status>/.exec(t) || [])[1];
          const summary = (/<summary>([\s\S]*?)<\/summary>/.exec(t) || [])[1] || '';
          const em = /exit code:?\s*(\d+)/i.exec(summary);
          let exitCode = em ? Number(em[1]) : null;
          if (exitCode === null && status) exitCode = status.trim() === 'completed' ? 0 : 1;
          notes.set(idm[1].trim(), {status, exitCode});
        }
      }
    }
  }

  for (const run of runs) {
    const n = notes.get(run.id);
    if (n) {
      run.exitCode = n.exitCode;
      continue;
    }
    const r = results.get(run.id);
    if (!r || /running in background/i.test(r.text)) continue;
    if (r.isError) {
      const em = /exit code:?\s*(\d+)/i.exec(r.text);
      run.exitCode = em ? Number(em[1]) : 1;
    } else {
      run.exitCode = 0;
    }
  }

  return {
    questions: questionIds.size,
    fixPrepares: fixes,
    tierRuns: runs.map(({form, story, exitCode}) => ({form, story, exitCode})),
    tierResults,
    landedChecks,
  };
}

// --- time (design.md decision 10) --------------------------------------------------------------

const stampMs = (e) => {
  const t = Date.parse(e && e.timestamp);
  return Number.isFinite(t) ? t : null;
};

// Sorted, disjoint intervals [a, b] with a < b.
function union(list) {
  const sorted = list.filter((x) => x && x[1] > x[0]).map((x) => [x[0], x[1]]).sort((p, q) => p[0] - q[0]);
  const out = [];
  for (const x of sorted) {
    const last = out[out.length - 1];
    if (last && x[0] <= last[1]) last[1] = Math.max(last[1], x[1]);
    else out.push(x);
  }
  return out;
}

// a minus b, both from union().
function subtract(a, b) {
  const out = [];
  for (const [s, e] of a) {
    let from = s;
    for (const [bs, be] of b) {
      if (be <= from || bs >= e) continue;
      if (bs > from) out.push([from, bs]);
      from = Math.max(from, be);
      if (from >= e) break;
    }
    if (from < e) out.push([from, e]);
  }
  return out;
}

function isHumanPrompt(e) {
  const kind = e.origin && e.origin.kind;
  if (kind) return kind === 'human';
  const c = e.message && e.message.content;
  if (Array.isArray(c) && c.some((b) => b && b.type === 'tool_result')) return false;
  const t = messageText(e);
  return t.trim() !== '' && !t.includes('<task-notification>');
}

// Run interval, busy intervals and waits for the human of one conductor session.
function runTiming(entries, change, workers, sum, landedChecks = []) {
  const idx = matchIndex(entries, change);
  let runStart = null;
  for (let i = Math.max(idx, 0); i < entries.length && runStart === null; i++) runStart = stampMs(entries[i]);
  if (runStart === null) runStart = Date.parse(sum.start);
  if (!Number.isFinite(runStart)) return {runStart: null, runEnd: null, waits: [], waitMs: 0};

  const calls = new Map(); // tool_use id -> { run, bg, ask, at, tier }
  const hard = []; // workers and background calls: always run time
  const checks = []; // { form, at, end } per tier.js call of the change, `land` calls included
  const turns = []; // conductor turns set off by a notification or hand-back
  const questions = [];
  const gaps = [];
  let activity = runStart;
  let pending = null; // time of an end_turn with no later prompt yet
  let working = null; // start of conductor work set off by a notification or hand-back
  for (const e of entries) {
    const t = stampMs(e);
    if (e.type === 'assistant') {
      for (const b of blocks(e)) {
        if (!b || b.type !== 'tool_use' || !b.id) continue;
        const cmd = b.input && typeof b.input.command === 'string' ? b.input.command : '';
        const run = b.name === 'Bash' && (cmd.includes('epic.js') || cmd.includes('tier.js')) && cmd.includes(change);
        const bg = b.name === 'Bash' && !!(b.input && b.input.run_in_background === true);
        const fm = run && cmd.includes('tier.js') ? TIER_CALL.exec(cmd) : null;
        const tier = fm ? {form: fm[1], at: t, end: null} : null;
        if (tier && t !== null) checks.push(tier);
        calls.set(b.id, {run, bg, ask: b.name === 'AskUserQuestion', at: t, tier});
        if (run && t !== null) activity = Math.max(activity, t);
      }
      if (t !== null && e.message && e.message.stop_reason === 'end_turn') {
        if (working !== null) {
          turns.push([working, t]);
          working = null;
        }
        if (pending === null) pending = t;
      }
    } else if (e.type === 'user') {
      for (const b of blocks(e)) {
        const c = b && b.type === 'tool_result' ? calls.get(b.tool_use_id) : null;
        if (!c || t === null) continue;
        if (c.ask && c.at !== null) questions.push([c.at, t]);
        if (c.run) activity = Math.max(activity, t);
        if (c.tier && !c.bg && c.tier.end === null) c.tier.end = t;
      }
      const text = messageText(e);
      if (text.includes('<task-notification>')) {
        const m = /<tool-use-id>([\s\S]*?)<\/tool-use-id>/.exec(text);
        const c = m ? calls.get(m[1].trim()) : null;
        if (c && t !== null) {
          if (c.bg && c.at !== null) hard.push([c.at, t]);
          if (c.run) activity = Math.max(activity, t);
          if (c.tier && c.tier.end === null) c.tier.end = t;
        }
      }
      if (t !== null) {
        const kind = e.origin && e.origin.kind;
        if (pending !== null && isHumanPrompt(e)) {
          gaps.push([pending, t]);
          pending = null;
          working = null;
        } else if (pending !== null && (kind === 'task-notification' || kind === 'peer' || text.includes('<task-notification>'))) {
          if (working === null) working = t;
        }
      }
    }
  }
  for (const w of workers) {
    const a = Date.parse(w.start);
    const b = Date.parse(w.end);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      hard.push([a, b]);
      activity = Math.max(activity, b);
    }
  }
  const runEnd = Math.max(runStart, activity);
  const clip = ([a, b]) => [Math.max(a, runStart), Math.min(b, runEnd)];
  const asked = union(questions.map(clip));
  // An open question is never conductor work, even inside a turn set off by a notification.
  const busy = union([...hard, ...subtract(union(turns), asked)]);
  const waits = subtract(union([...asked, ...gaps.map(clip)]), busy);
  // Active time split into parts that add up: a worker ran, else a check ran, else the conductor.
  const length = (list) => list.reduce((n, [a, b]) => n + (b - a), 0);
  const active = subtract([[runStart, runEnd]], waits);
  const building = subtract(union(workers.map((w) => clip([Date.parse(w.start), Date.parse(w.end)]))
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b))), waits);
  const done = checks.filter((c) => c.end !== null);
  const checking = subtract(subtract(union(done.map((c) => clip([c.at, c.end]))), building), waits);
  // A check inside a `land` call is timed by its own result, not by the call.
  const runs = (form) => {
    const list = done.filter((c) => c.form === form).map((c) => c.end - c.at)
      .concat(landedChecks.filter((c) => c.form === form).map((c) => c.ms));
    return {runs: list.length, ms: list.reduce((n, x) => n + x, 0), longestMs: list.length ? Math.max(...list) : 0};
  };
  const buildingMs = length(building);
  const checkingMs = length(checking);
  return {
    runStart: new Date(runStart).toISOString(),
    runEnd: new Date(runEnd).toISOString(),
    waits,
    waitMs: length(waits),
    split: {
      buildingMs,
      checkingMs,
      conductorMs: Math.max(0, length(active) - buildingMs - checkingMs),
      component: runs('component'),
      full: runs('full'),
    },
  };
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function sessionFiles(dir) {
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl'));
  } catch {
    return [];
  }
}

// The worker records of a session's subagents folder, oldest first; null without the folder.
function readWorkers(sub, change) {
  let files;
  try {
    files = fs.readdirSync(sub);
  } catch {
    return null;
  }
  const workers = [];
  for (const sf of files.filter((n) => n.endsWith('.jsonl'))) {
    const meta = readJson(path.join(sub, sf.replace(/\.jsonl$/, '.meta.json')));
    if (!meta || meta.agentType !== WORKER_TYPE) continue;
    const w = workerRecord(readEntries(path.join(sub, sf)), change, meta, path.join(sub, sf));
    workers.push({id: sf.replace(/\.jsonl$/, ''), ...w});
  }
  return workers.sort((a, b) => String(a.start).localeCompare(String(b.start)));
}

const byStart = (a, b) => String(a.start).localeCompare(String(b.start));

// Every session that started a Bobbin worker, of any change, with its worker records.
function findAllRuns(dir) {
  const sessions = [];
  for (const f of sessionFiles(dir)) {
    const id = f.slice(0, -'.jsonl'.length);
    const workers = readWorkers(path.join(dir, id, 'subagents'), null);
    if (!workers || !workers.length) continue;
    const file = path.join(dir, f);
    sessions.push({id, file, ...summarize(readEntries(file)), workers});
  }
  return sessions.sort(byStart);
}

// Conductor sessions of the change, with their worker records.
function findRuns(dir, change) {
  const sessions = [];
  for (const f of sessionFiles(dir)) {
    const file = path.join(dir, f);
    const entries = readEntries(file);
    if (!matchesChange(entries, change)) continue;
    const id = f.slice(0, -'.jsonl'.length);
    const {landedChecks, ...conducted} = conductorRecord(entries, change);
    const workers = readWorkers(path.join(dir, id, 'subagents'), change);
    const rec = {
      id,
      file, ...summarize(entries), ...conducted,
      workers: workers || [],
      subagentsMissing: workers === null
    };
    const mine = rec.workers.filter((w) => !w.story || ofChange(w.story, change));
    Object.assign(rec, runTiming(entries, change, mine, rec, landedChecks));
    sessions.push(rec);
  }
  sessions.sort(byStart);
  return sessions;
}

module.exports = {projectsDir, slug, projectDir, readTranscript, findRuns, findAllRuns};
