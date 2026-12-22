'use strict';
// Start of a run: the shared helpers of the epic modules (paths, branches, the epic's stories,
// finding a story, story models) plus `start` and `ready`. All I/O goes through `deps`, so tests
// can replace any part of it; `defaultDeps()` uses the real repository. Git steps go through
// git.git([...]). Behavior: openspec/changes/epic-execution (design.md, specs/epic-execution).

const fs = require('fs');
const path = require('path');
const gitLib = require('./git.js');
const gate = require('./gate.js');
const models = require('./models.js');
const {DIR, ensureBobbinDir} = require('./bobbin-dir.js');
const {parseStories} = require('./stories.js');
const {validateStories} = require('./validate-stories.js');
const {checkConfig} = require('./validate-config.js');
const {noteText} = require('./notes.js');
const {readParked} = require('./lessons.js');
const {isGlob, matchGlob, samplePath, overlaps} = require('./glob.js');

const FIX_STORY = gate.FIX_STORY;

// --- paths and names --------------------------------------------------------------------------

const epicBranch = (change) => `bobbin/${change}`;
const storyBranch = (id) => `bobbin-story/${id}`;
const epicPath = (main, change) => path.join(main, DIR, 'epics', change);
const storyWorktree = (main, id) => path.join(main, DIR, 'worktrees', id);
const tasksRel = (change) => `openspec/changes/${change}/tasks.md`;

function defaultDeps() {
  return {
    git: gitLib.git,
    exists: (p) => fs.existsSync(p),
    readFile: (p) => fs.readFileSync(p, 'utf8'),
    listDir: (p) => {
      try {
        return fs.readdirSync(p);
      } catch {
        return [];
      }
    },
    branchExists: gitLib.branchExists,
    changedFiles: gitLib.changedFiles,
    ensureBobbinDir,
    checkConfig,
    loadGateConfig: gate.loadGateConfig,
    // Gate count files of the main checkout, as { story, exhausted, failures }.
    gateCounters: (main) => {
      const dir = path.join(main, DIR, 'gate');
      let names = [];
      try {
        names = fs.readdirSync(dir);
      } catch {
        return [];
      }
      return names.filter((n) => n.endsWith('.json')).map((n) => gate.readCounter(main, n.slice(0, -5)));
    },
  };
}

// --- shared helpers ---------------------------------------------------------------------------

// The stories of the change, from the epic worktree, else from the epic branch, else from the
// main checkout's HEAD. Returns { ok, parsed, source } or { ok: false, error }.
function readEpicStories(main, change, overrides = {}) {
  const deps = {...defaultDeps(), ...overrides};
  const wtFile = path.join(epicPath(main, change), tasksRel(change));
  try {
    if (deps.exists(wtFile)) return {
      ok: true,
      source: 'worktree',
      parsed: parseStories(change, deps.readFile(wtFile))
    };
    const ref = deps.branchExists(epicBranch(change), main) ? epicBranch(change) : 'HEAD';
    const text = deps.git(['show', `${ref}:${tasksRel(change)}`], main);
    return {ok: true, source: ref, parsed: parseStories(change, text)};
  } catch (err) {
    return {ok: false, error: `Cannot read ${tasksRel(change)} of change "${change}": ${err.message}`};
  }
}

// A story of the parsed change by ID. `<change>.fix-<n>` gives a fix story. Throws on an
// unknown ID.
function findStory(stories, id, change) {
  const fix = new RegExp(`^${change.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.fix-(\\d+)$`).exec(id);
  if (fix) {
    return {
      id,
      key: `fix-${fix[1]}`,
      title: `fix ${fix[1]}`,
      fix: true,
      number: Number(fix[1]),
      paths: null,
      depends: [],
      tasks: []
    };
  }
  const found = (stories || []).find((s) => s.id === id);
  if (!found) {
    const known = (stories || []).map((s) => s.id).filter(Boolean).join(', ');
    throw new Error(`Unknown story "${id}" in change "${change}"${known ? `; known stories: ${known}` : ''}`);
  }
  return {...found, fix: false};
}

// Components of the config that the story paths fall in (sample-path rule of insideComponents).
function storyComponents(config, paths) {
  const comps = Object.entries(config.components || {});
  const hit = new Set();
  for (const p of paths || []) {
    const probe = isGlob(p) ? samplePath(p) : p;
    for (const [name, c] of comps) {
      if ((c.paths || []).some((g) => matchGlob(g, probe))) hit.add(name);
    }
  }
  return [...hit];
}

// { worker, escalator }: the strongest of each over the components the paths fall in.
function storyModels(config, paths) {
  const names = storyComponents(config, paths);
  const sources = names.length ? names.map((n) => config.components[n].models || config.models) : [config.models];
  const pick = (role) => sources.map((m) => m[role]).reduce((a, b) => models.stronger(a, b));
  return {worker: pick('worker'), escalator: pick('escalator')};
}

// A fix story uses the top-level fixer for every attempt. `component` is the strongest fixer that
// the components of `paths` set themselves, or null (no paths, or no component sets one).
function fixModels(config, paths) {
  const own = storyComponents(config, paths || [])
    .map((n) => config.components[n].ownFixer)
    .filter(Boolean);
  const component = own.length ? own.reduce((a, b) => models.stronger(a, b)) : null;
  return {component, worker: config.models.fixer, escalator: config.models.fixer};
}

const isDone = (s) => s.tasks.length > 0 && s.tasks.every((t) => t.done);

function commitsAhead(deps, worktree, change) {
  const n = parseInt(deps.git(['rev-list', '--count', `${epicBranch(change)}..HEAD`], worktree).trim(), 10);
  return Number.isFinite(n) ? n : 0;
}

function leftoverInfo(deps, main, change, id) {
  const wt = storyWorktree(main, id);
  const files = deps.changedFiles(wt);
  return {
    worktree: wt,
    changed: files.length,
    files,
    commitsAhead: commitsAhead(deps, wt, change),
    exhausted: deps.gateCounters(main).some((c) => c.story === id && c.exhausted),
  };
}

// --- start ------------------------------------------------------------------------------------

function fail(stage, extra) {
  return {ok: false, stage, ...extra};
}

// The effective worker limit from the hint (`sequential`, a number or nothing) and max_workers.
function effectiveLimit(hint, max) {
  if (hint === undefined || hint === null || hint === '') return {limit: max, note: null};
  if (hint === 'sequential') return {limit: 1, note: null};
  const n = Number(hint);
  if (!Number.isInteger(n) || n < 1) return {error: `The hint "${hint}" must be "sequential" or a whole number of at least 1`};
  if (n > max) return {limit: max, note: `The hint ${n} was lowered to max_workers ${max} from bobbin.yaml`};
  return {limit: n, note: null};
}

// args: { hint }. Never throws for a reported problem; returns { ok: false, stage, ... }.
function start(main, change, args = {}, overrides = {}) {
  const deps = {...defaultDeps(), ...overrides};
  try {
    const cfg = deps.checkConfig(main);
    if (!cfg.ok) return fail('config', {errors: cfg.errors});
    const config = cfg.config;

    const lim = effectiveLimit(args.hint, config.parallel.max_workers);
    if (lim.error) return fail('hint', {errors: [{code: 'bad-hint', message: lim.error, where: 'hint'}]});

    const branch = epicBranch(change);
    const epic = epicPath(main, change);
    const branchThere = deps.branchExists(branch, main);

    if (!branchThere) {
      const prefix = `openspec/changes/${change}/`;
      const dirty = deps.changedFiles(main).filter((f) => f.startsWith(prefix));
      if (dirty.length) return fail('uncommitted', {files: dirty});
    }

    const read = readEpicStories(main, change, deps);
    if (!read.ok) return fail('stories', {
      errors: [{
        code: 'tasks-unreadable',
        message: read.error,
        where: tasksRel(change)
      }]
    });
    const checked = validateStories(read.parsed, {components: config.components});
    if (!checked.ok) return fail('stories', {errors: checked.errors, warnings: checked.warnings});

    // Nothing has been created above this line.
    deps.ensureBobbinDir(main, 'epics');
    deps.ensureBobbinDir(main, 'worktrees');
    if (!branchThere) deps.git(['branch', branch, 'HEAD'], main);
    if (!deps.exists(epic)) {
      deps.git(['worktree', 'prune'], main);
      deps.git(['worktree', 'add', epic, branch], main);
    }

    const final = readEpicStories(main, change, deps);
    if (!final.ok) return fail('stories', {
      errors: [{
        code: 'tasks-unreadable',
        message: final.error,
        where: tasksRel(change)
      }]
    });
    const stories = final.parsed.stories.map((s) => {
      const hasWt = deps.exists(storyWorktree(main, s.id));
      const state = isDone(s) ? 'done' : hasWt ? 'running' : 'todo';
      const out = {
        id: s.id,
        key: s.key,
        title: s.title,
        paths: s.paths,
        depends: s.depends,
        state,
        models: storyModels(config, s.paths)
      };
      if (hasWt) out.leftover = leftoverInfo(deps, main, change, s.id);
      return out;
    });
    const fixPattern = new RegExp(`^${change.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.fix-\\d+$`);
    const fixes = deps
      .listDir(path.join(main, DIR, 'worktrees'))
      .filter((n) => fixPattern.test(n))
      .sort()
      .map((id) => ({id, ...leftoverInfo(deps, main, change, id)}));

    return {
      ok: true,
      change,
      branch,
      epic,
      resumed: branchThere,
      limit: lim.limit,
      note: lim.note,
      stories,
      fixes,
      warnings: [...(cfg.warnings || []).filter((w) => w.code === 'same-fixer'), ...checked.warnings],
      conductorNotes: [config.notes, (config.roleNotes || {}).conductor]
        .map((n) => noteText(n, main))
        .filter(Boolean),
      parkedLessons: readParked(main, change),
    };
  } catch (err) {
    return fail('error', {error: err.message});
  }
}

// --- ready ------------------------------------------------------------------------------------

// args: { running: [ids with a live worker], held: [ids], limit }
function ready(main, change, args = {}, overrides = {}) {
  const deps = {...defaultDeps(), ...overrides};
  try {
    const cfg = deps.loadGateConfig(main);
    if (!cfg.ok) return {ok: false, error: cfg.message};
    const read = readEpicStories(main, change, deps);
    if (!read.ok) return {ok: false, error: read.error};

    const running = args.running || [];
    const held = args.held || [];
    const limit = args.limit === undefined || args.limit === null ? cfg.config.parallel.max_workers : args.limit;
    const groups = read.parsed.stories;
    const byKey = new Map(groups.map((g) => [g.key, g]));
    const doneIds = new Set(groups.filter(isDone).map((g) => g.id));
    if (groups.every(isDone)) return {ok: true, done: true, stuck: false, dispatch: [], waiting: []};

    const hasWt = (g) => deps.exists(storyWorktree(main, g.id));
    // Stories with a worktree or a live worker are never dispatched; their paths still block.
    const active = groups.filter((g) => !doneIds.has(g.id) && (hasWt(g) || running.includes(g.id)));
    const activeIds = new Set(active.map((g) => g.id));

    // Held stories and, transitively, every story that depends on one of them.
    const blocked = new Set(held);
    for (let changed = true; changed;) {
      changed = false;
      for (const g of groups) {
        if (blocked.has(g.id) || doneIds.has(g.id)) continue;
        if (g.depends.some((k) => byKey.has(k) && blocked.has(byKey.get(k).id))) {
          blocked.add(g.id);
          changed = true;
        }
      }
    }

    const slots = limit - running.length;
    const dispatch = [];
    const waiting = [];
    const claimed = active.map((g) => g.paths || []);
    for (const g of groups) {
      if (doneIds.has(g.id) || activeIds.has(g.id) || held.includes(g.id)) continue;
      const deps_ = g.depends.map((k) => byKey.get(k)).filter(Boolean);
      let reason = null;
      if (blocked.has(g.id)) reason = 'blocked-by-held';
      else if (deps_.some((d) => !doneIds.has(d.id))) reason = 'depends';
      else if (claimed.some((ps) => ps.some((a) => (g.paths || []).some((b) => overlaps(a, b))))) reason = 'overlap';
      else if (dispatch.length >= slots) reason = 'limit';
      if (reason) {
        waiting.push({id: g.id, reason});
      } else {
        dispatch.push(g.id);
        claimed.push(g.paths || []);
      }
    }
    const stuck = dispatch.length === 0 && active.length === 0 && running.length === 0;
    return {ok: true, done: false, stuck, dispatch, waiting};
  } catch (err) {
    return {ok: false, error: err.message};
  }
}

module.exports = {
  FIX_STORY,
  epicBranch,
  storyBranch,
  epicPath,
  storyWorktree,
  tasksRel,
  defaultDeps,
  readEpicStories,
  findStory,
  storyComponents,
  storyModels,
  fixModels,
  isDone,
  effectiveLimit,
  start,
  ready,
};
