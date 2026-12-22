'use strict';
// Cleanup of a change's epic leftovers: the epic worktree and branch, the story worktrees and
// branches, the gate count files, and the parked lessons file `.bobbin/lessons/<change>.md`
// (reported as `removed.lessons`; it never adds to `needsForce`). Names come from epic-start.js,
// story removal and gate file handling from epic-prepare.js. Behavior:
// openspec/changes/go-asks-instead-of-stopping (design 5), openspec/changes/lessons-learned (design 8).

const path = require('path');
const start = require('./epic-start.js');
const prepare = require('./epic-prepare.js');
const gitLib = require('./git.js');
const {parseStories} = require('./stories.js');
const {DIR} = require('./bobbin-dir.js');

function defaultDeps() {
  return {...prepare.defaultDeps(), isMerged: gitLib.isMerged};
}

// Whether `id` is the change itself or one of its stories (`<change>.*`); `-v2` does not match.
const belongs = (change, id) => id === change || id.startsWith(`${change}.`);

function storyBranches(deps, main, change) {
  const prefix = 'bobbin-story/';
  const out = deps.git(['for-each-ref', '--format=%(refname:short)', `refs/heads/${prefix}`], main);
  return out.split(/\r?\n/).map((s) => s.trim()).filter((n) => n.startsWith(prefix))
    .map((n) => n.slice(prefix.length)).filter((id) => belongs(change, id));
}

// { name, story } of each gate file of the change.
function gateFilesOf(deps, main, change) {
  const dir = path.join(main, DIR, 'gate');
  const found = [];
  for (const name of deps.listDir(dir)) {
    if (!name.endsWith('.json')) continue;
    let data;
    try {
      data = JSON.parse(deps.readFile(path.join(dir, name)));
    } catch {
      continue;
    }
    if (data && typeof data.story === 'string' && belongs(change, data.story)) found.push({name, story: data.story});
  }
  return found;
}

// Files the epic branch changed since its merge base with HEAD whose content differs in HEAD.
function lostFiles(deps, main, branch) {
  const base = deps.git(['merge-base', 'HEAD', branch], main).trim();
  const split = (s) => s.split('\0').filter(Boolean);
  const changed = new Set(split(deps.git(['diff', '--name-only', '--no-renames', '-z', base, branch, '--'], main)));
  return split(deps.git(['diff', '--name-only', '--no-renames', '-z', 'HEAD', branch, '--'], main))
    .filter((f) => changed.has(f)).sort();
}

// The unticked tasks of the change's tasks.md in the main checkout, as "<number> <text>".
function untickedTasks(deps, main, change) {
  const file = path.join(main, start.tasksRel(change));
  if (!deps.exists(file)) return [];
  const parsed = parseStories(change, deps.readFile(file));
  return [...parsed.stories.flatMap((g) => g.tasks), ...parsed.outside]
    .filter((t) => !t.done).map((t) => [t.number, t.text].filter(Boolean).join(' '));
}

// opts: { dryRun, force }. Returns { ok, change, epic, lost, needsForce, removed } or
// { ok: false, error }.
function cleanup(main, change, opts = {}, overrides = {}) {
  const deps = {...defaultDeps(), ...overrides};
  try {
    const {dryRun = false, force = false} = opts;
    const branch = start.epicBranch(change);
    const epicDir = start.epicPath(main, change);

    let epic = 'absent';
    let lost = [];
    if (deps.branchExists(branch, main)) {
      epic = deps.isMerged(branch, main) ? 'merged' : 'unmerged';
      if (epic === 'unmerged') lost = lostFiles(deps, main, branch);
    }

    const wtDir = path.join(main, DIR, 'worktrees');
    const wtIds = deps.listDir(wtDir).filter((n) => belongs(change, n)).sort();
    const branchIds = storyBranches(deps, main, change);
    const gate = gateFilesOf(deps, main, change);
    const storyIds = [...new Set([...wtIds, ...branchIds, ...gate.map((g) => g.story)])].sort();

    const needsForce = [];
    if (epic === 'unmerged') needsForce.push({
      code: 'epic-unmerged',
      message: `${branch} is not merged into the current branch`
    });
    for (const id of wtIds) needsForce.push({
      code: 'story-worktree',
      story: id,
      message: `The story worktree of ${id} is left`
    });
    const unticked = untickedTasks(deps, main, change);
    if (unticked.length) needsForce.push({
      code: 'unticked-tasks',
      tasks: unticked,
      message: `${unticked.length} task(s) of ${change} are unticked`
    });

    const removed = {worktrees: [], branches: [], gateFiles: [], lessons: []};
    if (!force && needsForce.length) return {ok: true, change, epic, lost, needsForce, removed};

    if (deps.exists(epicDir)) removed.worktrees.push(epicDir);
    for (const id of wtIds) removed.worktrees.push(start.storyWorktree(main, id));
    if (epic !== 'absent') removed.branches.push(branch);
    for (const id of branchIds) removed.branches.push(start.storyBranch(id));
    removed.gateFiles = gate.map((g) => g.name).sort();
    const parked = path.join(main, DIR, 'lessons', `${change}.md`);
    if (deps.exists(parked)) removed.lessons.push(parked);

    if (!dryRun) {
      for (const p of removed.lessons) deps.removeFile(p);
      for (const id of storyIds) {
        const r = prepare.discard(main, change, id, deps);
        if (!r.ok) return {ok: false, error: r.error};
      }
      if (deps.exists(epicDir)) {
        try {
          deps.git(['worktree', 'remove', '--force', epicDir], main);
        } catch {
          deps.rmDir(epicDir);
        }
      }
      deps.git(['worktree', 'prune'], main);
      if (deps.branchExists(branch, main)) deps.git(['branch', '-D', branch], main);
    }
    return {ok: true, change, epic, lost, needsForce, removed};
  } catch (err) {
    return {ok: false, error: err.message};
  }
}

module.exports = {cleanup};
