'use strict';
// Finds and reads Claude Code transcripts of a change's conductor sessions and their workers.
// Read-only. Takes only the few fields it needs and skips what it does not know.

const fs = require('fs');
const os = require('os');
const path = require('path');

const WORKER_TYPE = 'bobbin:bobbin-worker';

// ~/.claude/projects, or $CLAUDE_CONFIG_DIR/projects.
function projectsDir(env = process.env) {
  const base = env && env.CLAUDE_CONFIG_DIR ? env.CLAUDE_CONFIG_DIR : path.join(os.homedir(), '.claude');
  return path.join(base, 'projects');
}

// Every character that is not a letter or digit becomes '-'.
function slug(folder) {
  return String(folder).replace(/[^A-Za-z0-9]/g, '-');
}

// { dir, tried }: dir is the project folder or null; tried is the path that was looked for.
function projectDir(main, { env = process.env, platform = process.platform } = {}) {
  const root = projectsDir(env);
  const name = slug(main);
  const tried = path.join(root, name);
  let names = [];
  try { names = fs.readdirSync(root); } catch { names = []; }
  if (names.includes(name)) return { dir: tried, tried };
  if (platform === 'win32') {
    const hit = names.find((n) => n.toLowerCase() === name.toLowerCase());
    if (hit) return { dir: path.join(root, hit), tried };
  }
  return { dir: null, tried };
}

function readEntries(file) {
  const out = [];
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return out; }
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const obj = JSON.parse(line);
      if (obj && typeof obj === 'object') out.push(obj);
    } catch { /* half-written or bad line */ }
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

function sumUsage(entries) {
  const last = new Map(); // message.id -> { model, usage }
  let anon = 0;
  for (const e of entries) {
    if (e.type !== 'assistant' || !e.message) continue;
    const { model, usage } = e.message;
    if (!usage || !model || model === '<synthetic>') continue;
    const id = e.message.id || `anon-${anon++}`;
    last.set(id, { model, usage });
  }
  const total = {};
  for (const { model, usage } of last.values()) {
    const t = total[model] || (total[model] = { input: 0, output: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0 });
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

function summarize(entries) {
  const stamps = entries.map((e) => e.timestamp).filter((t) => typeof t === 'string');
  return {
    start: stamps.length ? stamps[0] : null,
    end: stamps.length ? stamps[stamps.length - 1] : null,
    usage: sumUsage(entries),
  };
}

// { start, end, usage } where usage maps full model ID to token counts.
function readTranscript(file) {
  return summarize(readEntries(file));
}

function firstWord(s) {
  const m = /^\s*(\S+)/.exec(s || '');
  return m ? m[1] : '';
}

function matchesChange(entries, change) {
  const slash = new RegExp(`^\\s*/bobbin:run\\s+${escapeRe(change)}(\\s|$)`);
  for (const e of entries) {
    if (e.type === 'queue-operation' && typeof e.content === 'string' && slash.test(e.content)) return true;
    if (e.type === 'user') {
      const t = messageText(e);
      if (slash.test(t)) return true;
      if (t.includes('<command-name>/bobbin:run</command-name>')) {
        const m = /<command-args>([\s\S]*?)<\/command-args>/.exec(t);
        if (m && firstWord(m[1]) === change) return true;
      }
    }
    if (e.type === 'assistant') {
      for (const b of blocks(e)) {
        if (b && b.type === 'tool_use' && b.name === 'Skill' && b.input
          && (b.input.skill === 'bobbin:conductor' || b.input.skill === 'conductor')
          && firstWord(b.input.args) === change) return true;
      }
    }
  }
  return false;
}

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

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

function workerRecord(entries, change, meta, file, modelsData) {
  const sum = summarize(entries);
  const brief = messageText(entries.find((e) => e.type === 'user'));
  const prefix = `${change}.`;
  let story = storyLines(brief).find((s) => s.startsWith(prefix)) || null;
  const finalText = lastAssistantText(entries);
  if (!story) {
    const fromFinal = storyLines(finalText);
    story = fromFinal.filter((s) => s.startsWith(prefix)).pop() || fromFinal.pop() || null;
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
    const list = modelsData && modelsData.models ? modelsData.models : [];
    const hit = list.find((m) => ids.includes(m.model));
    model = hit ? hit.alias : null;
  }
  return { file, story, result, gateBlocks, model, ...sum };
}

function toolResultText(b) {
  return blockText(b);
}

function conductorRecord(entries, change) {
  const questionIds = new Set();
  const fixes = [];
  const runs = [];
  const runById = new Map();
  const results = new Map(); // tool_use_id -> { text, isError }
  const notes = new Map(); // tool_use_id -> { status, exitCode }
  const tierResults = [];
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
            const fm = /\btier\.js\s+(?:\S+\s+)*?(full|component)\b/.exec(cmd);
            if (fm && !runById.has(id)) {
              const run = { id, form: fm[1], story: null, exitCode: null };
              if (fm[1] === 'component') {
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
          if (b.tool_use_id) results.set(b.tool_use_id, { text, isError: !!b.is_error });
          for (const line of text.split(/\r?\n/)) {
            const t = line.trim();
            if (!t.startsWith('{')) continue;
            try {
              const o = JSON.parse(t);
              if (o && typeof o === 'object' && 'tier' in o && 'steps' in o) {
                tierResults.push({ tier: o.tier, story: o.story || null, flaky: Array.isArray(o.flaky) ? o.flaky : [] });
              }
            } catch { /* not json */ }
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
          notes.set(idm[1].trim(), { status, exitCode });
        }
      }
    }
  }

  for (const run of runs) {
    const n = notes.get(run.id);
    if (n) { run.exitCode = n.exitCode; continue; }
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
    tierRuns: runs.map(({ form, story, exitCode }) => ({ form, story, exitCode })),
    tierResults,
  };
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

// Conductor sessions of the change, with their worker records.
function findRuns(dir, change, { models } = {}) {
  let modelsData = models || null;
  if (!modelsData) {
    try { modelsData = require('./models').loadModels(); } catch { modelsData = null; }
  }
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')); } catch { return []; }
  const sessions = [];
  for (const f of files) {
    const file = path.join(dir, f);
    const entries = readEntries(file);
    if (!matchesChange(entries, change)) continue;
    const id = f.slice(0, -'.jsonl'.length);
    const sub = path.join(dir, id, 'subagents');
    const rec = { id, file, ...summarize(entries), ...conductorRecord(entries, change), workers: [], subagentsMissing: false };
    let subFiles = null;
    try { subFiles = fs.readdirSync(sub); } catch { subFiles = null; }
    if (subFiles === null) {
      rec.subagentsMissing = true;
    } else {
      for (const sf of subFiles.filter((n) => n.endsWith('.jsonl'))) {
        const meta = readJson(path.join(sub, sf.replace(/\.jsonl$/, '.meta.json')));
        if (!meta || meta.agentType !== WORKER_TYPE) continue;
        const w = workerRecord(readEntries(path.join(sub, sf)), change, meta, path.join(sub, sf), modelsData);
        rec.workers.push({ id: sf.replace(/\.jsonl$/, ''), ...w });
      }
      rec.workers.sort((a, b) => String(a.start).localeCompare(String(b.start)));
    }
    sessions.push(rec);
  }
  sessions.sort((a, b) => String(a.start).localeCompare(String(b.start)));
  return sessions;
}

module.exports = { projectsDir, slug, projectDir, readTranscript, findRuns };
