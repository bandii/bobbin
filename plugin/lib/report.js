'use strict';
// The numbers of the run report: addUsage sums token counts, compute(data) turns
// plain data into story rows and run totals (pure), collect(main, change, deps) gathers the data
// from tasks.md, git, worktrees and the transcripts. Read-only. Rules:
// openspec/specs/run-report/spec.md.

const fs = require('fs');
const path = require('path');
const gitLib = require('./git.js');
const modelsLib = require('./models.js');
const transcripts = require('./transcripts.js');
const epicStart = require('./epic-start.js');
const {contextUse} = require('./context-use.js');

const MISSING = 'missing';
const NOT_RECORDED = 'not recorded';
// Claude records have cacheWrite5m and cacheWrite1h; other hosts have reasoning and one cacheWrite.
const USAGE_FIELDS = ['input', 'output', 'cacheWrite5m', 'cacheWrite1h', 'cacheRead', 'reasoning', 'cacheWrite'];

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// --- usage -------------------------------------------------------------------------------------

// A sum has only the fields that a source has, so an absent count never turns into 0.
function addUsage(into, from) {
  for (const [model, u] of Object.entries(from || {})) {
    const t = into[model] || (into[model] = {});
    for (const k of USAGE_FIELDS) {
      if (u && typeof u[k] === 'number') t[k] = (t[k] || 0) + u[k];
    }
  }
  return into;
}

// --- context ----------------------------------------------------------------------------------

// records: findRuns sessions or workers. min and average are null without a call.
function addContext(records) {
  let calls = 0;
  let sum = 0;
  let min = null;
  for (const {context: c} of records) {
    if (!c || !c.calls) continue;
    calls += c.calls;
    sum += c.sum;
    min = min === null ? c.min : Math.min(min, c.min);
  }
  return {calls, min, average: calls ? Math.round(sum / calls) : null};
}

// --- compute ----------------------------------------------------------------------------------

const ms = (a, b) => {
  const x = Date.parse(a);
  const y = Date.parse(b);
  return Number.isFinite(x) && Number.isFinite(y) ? Math.max(0, y - x) : null;
};

// Length of the part of [a, b] (ms) that lies in the waits, from findRuns sessions.
function waitedIn(sessions, a, b) {
  let n = 0;
  for (const s of sessions) {
    for (const [x, y] of s.waits || []) n += Math.max(0, Math.min(y, b) - Math.max(x, a));
  }
  return n;
}

const percent = (n, d) => (d > 0 ? Math.round((n / d) * 100) : null);

// A worker record has model (the alias) and may have modelRef (the full model reference, which is
// shown instead of the alias) and modelRank (the numeric rank of its role: worker and fixer 0,
// escalator 1, recorded by OpenCode briefs). Escalation detection prefers modelRank and falls back
// to the alias rank for old records without it.
// data: { change, stories (parsed story groups), commits (Story: trailer values), worktrees (folder
// names), sessions (findRuns records), known, main (the main checkout), platform }.
// The result has no contextUse when the reader of the records gives no contexts.
function compute(data) {
  const change = data.change;
  const stories = data.stories || [];
  const sessions = data.sessions || [];
  const trailers = new Set(data.commits || []);
  const worktrees = new Set(data.worktrees || []);
  const noSessions = sessions.length === 0;
  const fixRe = new RegExp(`^${escapeRe(change)}\\.fix-(\\d+)$`);

  const workers = [];
  for (const s of sessions) for (const w of s.workers || []) workers.push(w);
  workers.sort((a, b) => String(a.start).localeCompare(String(b.start)));
  const tierResults = sessions.flatMap((s) => s.tierResults || []);

  function row(id, key, title, fix, doneByBoxes) {
    const attempts = workers.filter((w) => w.story === id);
    let state = 'to do';
    if (doneByBoxes || trailers.has(id)) state = 'done';
    else if (worktrees.has(id)) state = 'running';
    const r = {id, key, title, fix, state};
    if (noSessions) {
      Object.assign(r, {
        attempts: MISSING, models: MISSING, escalated: MISSING, gateBlocks: MISSING,
        flaky: MISSING, usage: MISSING, time: MISSING,
      });
      return r;
    }
    // The rank of an attempt: the recorded role rank when there is one, else the alias rank.
    // Records with neither (no model and no modelRank) do not count, as before.
    const rankOf = (w) => {
      if (typeof w.modelRank === 'number') return w.modelRank;
      return w.model ? modelsLib.rank(w.model) : null;
    };
    const ranks = attempts.map(rankOf).filter((r) => r !== null);
    let escalated = false;
    if (ranks.length > 1) {
      const first = ranks[0];
      escalated = ranks.slice(1).some((r) => r > first);
    }
    const recorded = tierResults.filter((t) => t.story === id);
    const usage = {};
    for (const w of attempts) addUsage(usage, w.usage);
    const starts = attempts.map((w) => w.start).filter(Boolean).sort();
    const ends = attempts.map((w) => w.end).filter(Boolean).sort();
    let time = null;
    if (starts.length && ends.length) {
      time = ms(starts[0], ends[ends.length - 1]);
      if (time !== null) {
        const a = Date.parse(starts[0]);
        time = Math.max(0, time - waitedIn(sessions, a, a + time));
      }
    }
    Object.assign(r, {
      attempts: attempts.length,
      models: attempts.map((w) => w.modelRef || w.model).filter(Boolean),
      escalated,
      gateBlocks: attempts.reduce((n, w) => n + (w.gateBlocks || 0), 0),
      flaky: recorded.length ? recorded.reduce((n, t) => n + (t.flaky || []).length, 0) : NOT_RECORDED,
      usage,
      time,
    });
    return r;
  }

  const rows = stories
    .filter((s) => s.id)
    .map((s) => row(s.id, s.key, s.title, false, s.tasks.length > 0 && s.tasks.every((t) => t.done)));

  // Fix stories: prepared IDs per session (the counter restarts in each session), workers' IDs
  // and worktrees; commits with a trailer are the floor.
  const fixPrepared = sessions.reduce((n, s) => n + new Set(s.fixPrepares || []).size, 0);
  const fixIds = new Set();
  for (const id of [...trailers, ...worktrees, ...workers.map((w) => w.story)]) {
    if (id && fixRe.test(id)) fixIds.add(id);
  }
  for (const s of sessions) for (const id of s.fixPrepares || []) fixIds.add(id);
  const fixRows = [...fixIds]
    .sort((a, b) => Number(fixRe.exec(a)[1]) - Number(fixRe.exec(b)[1]))
    .map((id) => row(id, `fix-${fixRe.exec(id)[1]}`, `fix ${fixRe.exec(id)[1]}`, true, false));
  const fixCommits = [...trailers].filter((id) => fixRe.test(id)).length;
  const fixCount = Math.max(fixPrepared, fixCommits);

  // Red-epic episodes: failed full runs in a row are one episode; a pass or a new session ends it.
  // tierRuns holds `tier.js full` runs and the full runs inside landing calls, in transcript order;
  // `land` calls themselves are skipped, as their exit code may come from tier 2.
  let redEpisodes = 0;
  for (const s of sessions) {
    let failing = false;
    for (const run of s.tierRuns || []) {
      if (run.form !== 'full' || run.exitCode === null || run.exitCode === undefined) continue;
      if (run.exitCode === 0) failing = false;
      else if (!failing) {
        failing = true;
        redEpisodes++;
      }
    }
  }

  const done = rows.filter((r) => r.state === 'done').length;
  let attempted = 0;
  let firstPass = 0;
  let escalatedCount = 0;
  if (!noSessions) {
    for (const r of rows) {
      if (r.attempts >= 1) attempted++;
      if (r.state === 'done' && r.attempts === 1) firstPass++;
      if (r.escalated) escalatedCount++;
    }
  }

  const conductorUsage = {};
  const workerUsage = {};
  for (const s of sessions) {
    addUsage(conductorUsage, s.usage);
    for (const w of s.workers || []) addUsage(workerUsage, w.usage);
  }
  const allUsage = addUsage(addUsage({}, conductorUsage), workerUsage);

  // Run interval per session; old data without it falls back to the whole session.
  let sessionTime = 0;
  let waiting = 0;
  // Split of the active time; null when no session has one (old data).
  let split = null;
  const checkRuns = () => ({runs: 0, ms: 0, longestMs: 0});
  for (const s of sessions) {
    if (s.runStart && s.runEnd) {
      sessionTime += ms(s.runStart, s.runEnd) || 0;
      waiting += s.waitMs || 0;
      if (s.split) {
        if (!split) split = {buildingMs: 0, checkingMs: 0, conductorMs: 0, component: checkRuns(), full: checkRuns()};
        for (const k of ['buildingMs', 'checkingMs', 'conductorMs']) split[k] += s.split[k] || 0;
        for (const k of ['component', 'full']) {
          const from = s.split[k] || checkRuns();
          split[k].runs += from.runs;
          split[k].ms += from.ms;
          split[k].longestMs = Math.max(split[k].longestMs, from.longestMs);
        }
      }
    } else {
      sessionTime += ms(s.start, s.end) || 0;
    }
  }

  const missing = {
    noSessions,
    stories: rows.filter((r) => r.state === 'done' && (noSessions || r.attempts === 0)).map((r) => r.id),
    subagents: sessions.filter((s) => s.subagentsMissing).map((s) => s.id),
  };

  // Whole conductor sessions, and of their workers only those of the change.
  const ownWorkers = workers.filter((w) => !w.story || w.story === change || w.story.startsWith(`${change}.`));
  const recorded = noSessions || [...sessions, ...ownWorkers].some((r) => Array.isArray(r.contexts));
  const use = !recorded ? {} : {
    contextUse: noSessions
      ? MISSING
      : contextUse({main: data.main, conductors: sessions, workers: ownWorkers, platform: data.platform}),
  };

  return {
    change,
    known: data.known !== false,
    ...use,
    rows,
    fixRows,
    totals: {
      done,
      total: rows.length,
      firstAttemptPassRate: noSessions ? MISSING : attempted ? firstPass / attempted : null,
      firstAttemptPassPercent: noSessions ? MISSING : percent(firstPass, attempted),
      escalationRate: noSessions ? MISSING : attempted ? escalatedCount / attempted : null,
      escalationPercent: noSessions ? MISSING : percent(escalatedCount, attempted),
      fixStories: fixCount,
      redEpisodes: noSessions ? MISSING : redEpisodes,
      questions: noSessions ? MISSING : sessions.reduce((n, s) => n + (s.questions || 0), 0),
      sessions: sessions.length,
      time: noSessions ? MISSING : sessionTime,
      wallClock: noSessions ? MISSING : sessionTime,
      waiting: noSessions ? MISSING : waiting,
      active: noSessions ? MISSING : Math.max(0, sessionTime - waiting),
      split: noSessions ? MISSING : split,
      context: noSessions
        ? MISSING
        : {conductor: addContext(sessions), workers: addContext(workers)},
      tokens: noSessions
        ? MISSING
        : {
          conductor: {usage: conductorUsage},
          workers: {usage: workerUsage},
          all: {usage: allUsage},
        },
    },
    missing,
  };
}

// --- all runs ---------------------------------------------------------------------------------

// data: { main, platform, sessions (findAllRuns records) }. first and last are dates (YYYY-MM-DD,
// UTC) and null without a time stamp. The change of a worker is its story ID up to the first dot.
function computeAll(data) {
  const sessions = data.sessions || [];
  const workers = sessions.flatMap((s) => s.workers || []);
  const changes = new Set(workers.filter((w) => w.story).map((w) => w.story.split('.')[0]));
  const records = [...sessions, ...workers];
  const day = (stamps, pick) => {
    const list = stamps.map((t) => Date.parse(t)).filter(Number.isFinite);
    return list.length ? new Date(list.reduce((a, b) => pick(a, b))).toISOString().slice(0, 10) : null;
  };
  return {
    workers: workers.length,
    changes: changes.size,
    sessions: sessions.length,
    first: day(records.map((r) => r.start), Math.min),
    last: day(records.map((r) => r.end), Math.max),
    contextUse: sessions.length
      ? contextUse({main: data.main, conductors: sessions, workers, platform: data.platform})
      : MISSING,
  };
}

// --- collect ----------------------------------------------------------------------------------

function defaultDeps() {
  return {
    git: gitLib.git,
    env: process.env,
    platform: process.platform,
    exists: (p) => fs.existsSync(p),
    listDir: (p) => {
      try {
        return fs.readdirSync(p);
      } catch {
        return [];
      }
    },
    isDir: (p) => {
      try {
        return fs.statSync(p).isDirectory();
      } catch {
        return false;
      }
    },
    readEpicStories: epicStart.readEpicStories,
    projectDir: transcripts.projectDir,
    findRuns: transcripts.findRuns,
    findAllRuns: transcripts.findAllRuns,
  };
}

// Gathers what computeAll needs. Reads only the transcripts.
function collectAll(main, overrides = {}) {
  const deps = {...defaultDeps(), ...overrides};
  const found = deps.projectDir(main, {env: deps.env, platform: deps.platform});
  return {
    main,
    platform: deps.platform,
    sessions: found.dir ? deps.findAllRuns(found.dir) : [],
    projectDir: found.dir,
    projectTried: found.tried,
  };
}

// Gathers what compute needs. Reads only; changes no file.
function collect(main, change, overrides = {}) {
  const deps = {...defaultDeps(), ...overrides};

  const read = deps.readEpicStories(main, change);
  const stories = read && read.ok ? read.parsed.stories : [];

  let commits = [];
  try {
    const out = deps.git(['log', '--exclude=refs/heads/bobbin-story/*', '--all', '--format=%(trailers:key=Story,valueonly)'], main);
    commits = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  } catch {
    commits = [];
  }

  const worktrees = deps.listDir(path.join(main, '.bobbin', 'worktrees'));

  const found = deps.projectDir(main, {env: deps.env, platform: deps.platform});
  const sessions = found.dir ? deps.findRuns(found.dir, change) : [];

  const folder = `openspec/changes/${change}`;
  let known = deps.exists(path.join(main, 'openspec', 'changes', change)) || sessions.length > 0;
  if (!known) {
    try {
      known = deps.git(['ls-tree', '-d', epicStart.epicBranch(change), folder], main).trim() !== '';
    } catch {
      known = false;
    }
  }

  const changesDir = path.join(main, 'openspec', 'changes');
  const changes = known
    ? []
    : deps.listDir(changesDir).filter((n) => n !== 'archive' && deps.isDir(path.join(changesDir, n))).sort();

  return {
    change,
    main,
    platform: deps.platform,
    known,
    changes,
    stories,
    commits,
    worktrees,
    sessions,
    projectDir: found.dir,
    projectTried: found.tried,
  };
}

module.exports = {compute, computeAll, collect, collectAll, addUsage};
