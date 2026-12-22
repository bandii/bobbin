'use strict';
// Integration and merge of story worktrees: `integrate`, `merge` and `commitPlan`. All I/O goes
// through `deps`; git steps go through git.git([...]). The shared helpers come from epic-start.js
// and the fix scope and discard from epic-prepare.js. Behavior:
// openspec/specs/epic-execution/spec.md and openspec/specs/commit-messages/spec.md.

const fs = require('fs');
const path = require('path');
const gitLib = require('./git.js');
const gate = require('./gate.js');
const steps = require('./steps.js');
const start = require('./epic-start.js');
const prepare = require('./epic-prepare.js');
const {parseStories} = require('./stories.js');
const {validateStories} = require('./validate-stories.js');
const {matchGlob} = require('./glob.js');

function defaultDeps() {
  return {
    ...prepare.defaultDeps(),
    diffFiles: gitLib.diffFiles,
    isMerged: gitLib.isMerged,
    addedLines: gitLib.addedLines,
    writeFile: (p, text) => fs.writeFileSync(p, text),
  };
}

const lines = (out) => out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const fail = (stage, extra) => ({ok: false, stage, ...extra});

// Loads config and the story. Returns { config, story } or throws.
function context(deps, main, change, id) {
  const cfg = deps.loadGateConfig(main);
  if (!cfg.ok) throw new Error(cfg.message);
  const read = start.readEpicStories(main, change, deps);
  if (!read.ok) throw new Error(read.error);
  return {config: cfg.config, story: start.findStory(read.parsed.stories, id, change)};
}

// The allowed paths and the excluded ones of a story.
function scope(config, story, change) {
  if (story.fix) return prepare.fixScope(config, change);
  return {paths: story.paths || [], exclude: []};
}

function hasTrailer(message, id) {
  return message.split(/\r?\n/).some((l) => l.trim() === `Story: ${id}`);
}

// The message without its `Story:` lines and trailing blank lines; '' when nothing is left.
function stripStoryLines(message) {
  return message.split(/\r?\n/).filter((l) => !l.startsWith('Story:')).join('\n').replace(/\s+$/, '');
}

// --- integrate --------------------------------------------------------------------------------

// Stages, in order: budget, empty, commit, conflict, paths, untagged. Each ends the call with
// { ok: false, stage }. Returns { ok: false, error } for an error with nothing changed.
// `overrides.message` is the commit message; without it the subject is `feat(<change>): <title>`
// (`fix(...)` for a fix story). The commit always ends with exactly one `Story: <id>` trailer.
function integrate(main, change, id, overrides = {}) {
  const {message, ...rest} = overrides;
  const deps = {...defaultDeps(), ...rest};
  try {
    const {config, story} = context(deps, main, change, id);
    const wt = start.storyWorktree(main, id);
    if (!deps.exists(wt)) return {ok: false, error: `No worktree for story ${id} at ${wt}`};
    const epicRef = start.epicBranch(change);
    const g = (args) => deps.git(args, wt);

    if (deps.gateCounters(main).some((c) => c.story === id && c.exhausted)) {
      return fail('budget', {id, message: `The failed-verification budget of ${id} is used up`});
    }

    const changed = deps.changedFiles(wt);
    let ahead = parseInt(g(['rev-list', '--count', `${epicRef}..HEAD`]).trim(), 10) || 0;
    if (changed.length === 0 && ahead === 0) {
      return fail('empty', {id, message: `Story ${id} has no changes and no commit ahead of ${epicRef}`});
    }

    // Commit: one commit with the trailer. Work already committed (after a resume) is kept as is.
    const given = message === undefined ? '' : stripStoryLines(message);
    const subject = given || `${story.fix ? 'fix' : 'feat'}(${change}): ${story.title}`;
    const headMessage = ahead > 0 ? g(['log', '-1', '--format=%B']) : '';
    if (changed.length || ahead > 1 || (ahead === 1 && !hasTrailer(headMessage, id))) {
      try {
        const base = ahead > 0 ? g(['merge-base', epicRef, 'HEAD']).trim() : null;
        g(['add', '-A']);
        if (base) g(['reset', '--soft', base]);
        g(['commit', '-q', '-m', subject, '--trailer', `Story: ${id}`]);
      } catch (err) {
        return fail('commit', {id, message: err.message});
      }
      ahead = 1;
    }

    // Rebase on the epic tip; a conflict is aborted and reported.
    try {
      g(['rebase', epicRef]);
    } catch (err) {
      let conflicts = [];
      try {
        conflicts = lines(g(['diff', '--name-only', '--diff-filter=U']));
      } catch { /* none */
      }
      try {
        g(['rebase', '--abort']);
      } catch { /* nothing to abort */
      }
      return fail('conflict', {id, files: conflicts, message: err.message});
    }

    // Paths: every file of the diff against the epic must be allowed and not excluded.
    const files = deps.diffFiles(wt, epicRef);
    const {paths, exclude} = scope(config, story, change);
    const outside = files.filter((f) => !paths.some((p) => matchGlob(p, f)) || exclude.some((p) => matchGlob(p, f)));
    if (outside.length) return fail('paths', {id, files: outside, paths, exclude});

    // Tagged test: not for a fix story; the globs are those of the components owning a changed file.
    if (!story.fix) {
      const globs = steps.selectComponents(config, files).flatMap((n) => config.components[n].tests || []);
      if (!gate.hasTaggedTest({files, globs, change, addedLines: (f) => deps.addedLines(wt, f, epicRef)})) {
        return fail('untagged', {
          id,
          globs,
          message: gate.untaggedMessage(change, id, globs),
        });
      }
    }

    return {
      ok: true,
      change,
      id,
      worktree: wt,
      base: g(['rev-parse', epicRef]).trim(),
      head: g(['rev-parse', 'HEAD']).trim(),
      files
    };
  } catch (err) {
    return {ok: false, error: err.message};
  }
}

// --- merge ------------------------------------------------------------------------------------

// Changes `[ ]` to `[x]` on the given 1-based lines, keeping the line endings.
function tickLines(text, lineNumbers) {
  const parts = text.split(/(\r?\n)/); // text, separator, text, ...
  for (const n of lineNumbers) {
    const i = (n - 1) * 2;
    if (i < parts.length) parts[i] = parts[i].replace(/\[ \]/, '[x]');
  }
  return parts.join('');
}

// Ticks the story's boxes in its commit, fast-forwards the epic and removes the worktree.
// When the removal fails the result stays ok and carries `cleanup: { ok: false, worktree, error,
// message }`, because the epic has already moved.
function merge(main, change, id, overrides = {}) {
  const deps = {...defaultDeps(), ...overrides};
  try {
    const {story} = context(deps, main, change, id);
    const wt = start.storyWorktree(main, id);
    const epic = start.epicPath(main, change);
    if (!deps.exists(wt)) return {ok: false, error: `No worktree for story ${id} at ${wt}`};
    if (!deps.exists(epic)) return {ok: false, error: `No epic worktree at ${epic}; run start first`};
    const epicRef = start.epicBranch(change);
    const g = (args) => deps.git(args, wt);

    const ahead = parseInt(g(['rev-list', '--count', `${epicRef}..HEAD`]).trim(), 10) || 0;
    if (ahead !== 1) return fail('not-ready', {
      id,
      commitsAhead: ahead,
      message: `Story ${id} must be exactly one commit ahead of ${epicRef}, found ${ahead}`
    });
    if (!deps.isMerged(epicRef, wt, 'HEAD')) return fail('not-ready', {
      id,
      commitsAhead: ahead,
      message: `Story ${id} is not rebased on ${epicRef}`
    });
    const dirty = deps.changedFiles(wt);
    if (dirty.length) return fail('not-ready', {
      id,
      files: dirty,
      message: `The worktree of ${id} has uncommitted changes`
    });

    let ticked = [];
    if (!story.fix) {
      const file = path.join(wt, start.tasksRel(change));
      const text = deps.readFile(file);
      const mine = parseStories(change, text).stories.find((s) => s.id === id);
      const open = mine ? mine.tasks.filter((t) => !t.done).map((t) => t.line) : [];
      if (open.length) {
        deps.writeFile(file, tickLines(text, open));
        g(['add', '--', start.tasksRel(change)]);
        g(['commit', '-q', '--amend', '--no-edit']);
        ticked = open;
      }
    }

    deps.git(['merge', '--ff-only', start.storyBranch(id)], epic);
    const tip = deps.git(['rev-parse', 'HEAD'], epic).trim();
    // The epic has moved, so a cleanup that failed does not undo the merge: it is reported as a
    // warning on an ok result, because a leftover worktree blocks the cleanup and the archive.
    const removed = prepare.discard(main, change, id, deps);
    const result = {
      ok: true,
      change,
      id,
      tip,
      ticked,
      removedWorktree: removed.removedWorktree,
      removedBranch: removed.removedBranch
    };
    if (!removed.ok) {
      result.cleanup = {
        ok: false,
        worktree: wt,
        error: removed.error,
        message: `Story ${id} is merged, but cleaning up after it failed: ${removed.error}. `
          + `Close whatever holds ${wt}, then discard the story again; the leftovers block the `
          + 'cleanup and the archive of the change.',
      };
    }
    return result;
  } catch (err) {
    return {ok: false, error: err.message};
  }
}

// --- commit-plan ------------------------------------------------------------------------------

// Validates and commits edits under the change folder of the epic worktree.
// `overrides.message` is the commit message; without it the subject is `docs(<change>): edit plan`.
function commitPlan(main, change, overrides = {}) {
  const {message, ...rest} = overrides;
  const deps = {...defaultDeps(), ...rest};
  try {
    const cfg = deps.loadGateConfig(main);
    if (!cfg.ok) return {ok: false, error: cfg.message};
    const epic = start.epicPath(main, change);
    if (!deps.exists(epic)) return {ok: false, error: `No epic worktree at ${epic}; run start first`};

    const prefix = `openspec/changes/${change}/`;
    const dirty = deps.changedFiles(epic);
    const outside = dirty.filter((f) => !f.startsWith(prefix));
    if (outside.length) return fail('outside', {
      files: outside,
      message: `Files outside ${prefix} are changed in the epic worktree`
    });

    const read = start.readEpicStories(main, change, deps);
    if (!read.ok) return {ok: false, error: read.error};
    const checked = validateStories(read.parsed, {components: cfg.config.components});
    if (!checked.ok) return fail('stories', {errors: checked.errors, warnings: checked.warnings});

    if (dirty.length === 0) return {ok: true, change, committed: false, files: []};
    deps.git(['add', '--', prefix], epic);
    deps.git(['commit', '-q', '-m', message || `docs(${change}): edit plan`], epic);
    return {ok: true, change, committed: true, files: dirty, commit: deps.git(['rev-parse', 'HEAD'], epic).trim()};
  } catch (err) {
    return {ok: false, error: err.message};
  }
}

module.exports = {defaultDeps, tickLines, integrate, merge, commitPlan};
