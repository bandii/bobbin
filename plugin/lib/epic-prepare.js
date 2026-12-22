'use strict';
// Story worktrees and the worker brief: `prepare`, `discard`, the brief builder and the gate-file
// cleanup. All I/O goes through `deps`; git steps go through git.git([...]). The shared helpers
// (paths, stories, models) come from epic-start.js. Behavior:
// openspec/specs/epic-execution/spec.md and openspec/specs/epic-lock/spec.md.

const fs = require('fs');
const path = require('path');
const start = require('./epic-start.js');
const steps = require('./steps.js');
const {noteText} = require('./notes.js');
const {DIR} = require('./bobbin-dir.js');

const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

const resultReminder = (id) => 'End your final message with the result block, each on its own line:\n'
  + `STORY: ${id}\nRESULT: done | blocked | failed\nREASON: <short reason>`;

function defaultDeps() {
  return {
    ...start.defaultDeps(),
    removeFile: (p) => fs.rmSync(p, {force: true}),
    rmDir: (p) => fs.rmSync(p, {recursive: true, force: true}),
  };
}

// Throws on an ID that could not be a story ID (it becomes a folder and a branch name).
function checkId(id) {
  if (typeof id !== 'string' || !SAFE_ID.test(id) || id.includes('..')) throw new Error(`Invalid story ID "${id}"`);
}

// --- gate count files -------------------------------------------------------------------------

// Deletes the .bobbin/gate/*.json files whose `story` is the ID. Returns the deleted file names.
function clearGateFiles(deps, main, id) {
  const dir = path.join(main, DIR, 'gate');
  const cleared = [];
  for (const name of deps.listDir(dir)) {
    if (!name.endsWith('.json')) continue;
    const file = path.join(dir, name);
    let data;
    try {
      data = JSON.parse(deps.readFile(file));
    } catch {
      continue;
    }
    if (data && data.story === id) {
      deps.removeFile(file);
      cleared.push(name);
    }
  }
  return cleared;
}

// --- fix story scope --------------------------------------------------------------------------

// Every path owned by a component, except bobbin.yaml and the change folder. `exclude` lists what
// is left out, for the path check.
function fixScope(config, change) {
  const exclude = ['bobbin.yaml', `openspec/changes/${change}/**`];
  const paths = [];
  for (const c of Object.values(config.components || {})) {
    for (const p of c.paths || []) if (p !== 'bobbin.yaml' && !paths.includes(p)) paths.push(p);
  }
  return {paths, exclude};
}

// --- discard ----------------------------------------------------------------------------------

// { removedWorktree, removedBranch, errors }. A step that fails leaves its reason in `errors`
// (a locked folder on Windows, for one) and the later steps still run.
function removeStoryWorktree(deps, main, id) {
  const wt = start.storyWorktree(main, id);
  const branch = start.storyBranch(id);
  const errors = [];
  const existed = deps.exists(wt);
  if (existed) {
    try {
      deps.git(['worktree', 'remove', '--force', wt], main);
    } catch {
      try {
        deps.rmDir(wt); // no longer a registered worktree: remove the folder, then forget it
      } catch (err) {
        errors.push(`the worktree ${wt} could not be removed: ${err.message}`);
      }
    }
  }
  const removedWorktree = existed && !deps.exists(wt);
  if (existed && !removedWorktree && errors.length === 0) {
    errors.push(`the worktree ${wt} is still there`);
  }
  try {
    deps.git(['worktree', 'prune'], main);
  } catch (err) {
    errors.push(`worktree prune failed: ${err.message}`);
  }
  let removedBranch = false;
  try {
    if (deps.branchExists(branch, main)) {
      deps.git(['branch', '-D', branch], main);
      removedBranch = true;
    }
  } catch (err) {
    errors.push(`the branch ${branch} could not be deleted: ${err.message}`);
  }
  return {removedWorktree, removedBranch, errors};
}

// Removes the story's worktree, branch and gate count files. Succeeds when there is nothing.
function discard(main, change, id, overrides = {}) {
  const deps = {...defaultDeps(), ...overrides};
  try {
    checkId(id);
    const {errors, ...removed} = removeStoryWorktree(deps, main, id);
    const cleared = clearGateFiles(deps, main, id);
    if (errors.length) return {ok: false, change, id, ...removed, cleared, error: errors.join('; ')};
    return {ok: true, change, id, ...removed, cleared};
  } catch (err) {
    return {ok: false, error: err.message};
  }
}

// --- brief ------------------------------------------------------------------------------------

// The story's section of tasks.md, verbatim: from its heading to the next heading.
function storySection(text, story, all) {
  const lines = text.split(/\r?\n/);
  let end = lines.length;
  for (const g of all) if (g.line > story.line && g.line - 1 < end) end = g.line - 1;
  for (let i = story.line; i < lines.length; i++) {
    if (/^#\s/.test(lines[i]) && i < end) end = i;
  }
  return lines.slice(story.line - 1, end).join('\n').replace(/\s+$/, '');
}

// Quotes one argument for display in a shell command line, only when it needs it.
function shellArg(a) {
  return /^[A-Za-z0-9_@%+=:,./-]+$/.test(a) ? a : `"${a.replace(/(["\\$\`])/g, '\\$1')}"`;
}

// Story or component steps of the given components as ready-to-run command lines: one
// `cd "<worktree>" && <step>` per step, with the ID filled in. Workers run them exactly as shown,
// so the human's permission rules only need `cd` and the step programs.
function stepLines(config, names, kind, id, platform, worktree) {
  const out = [];
  for (const n of names) {
    for (const s of (config.components[n][kind] || [])) {
      const cmd = steps.substitute(steps.resolveCmd(s, platform), id).map(shellArg).join(' ');
      out.push(`- ${s.name} (${n}): \`cd "${worktree}" && ${cmd}\``);
    }
  }
  return out;
}

function mcpLine(config) {
  const list = (config.mcp || []).map((m) => (m.tool ? `${m.server}/${m.tool}` : m.server));
  return list.length ? `You may use these MCP tools: ${list.join(', ')}.` : 'You may use no MCP tools.';
}

function skillsLine(config) {
  const list = config.skills ? config.skills.worker : null;
  if (list == null) return 'You may use any installed skill except `bobbin:` skills. Follow the notes on which skills to use and when.';
  return list.length ? `You may use these skills with the Skill tool: ${list.join(', ')}.` : 'You may use no skills.';
}

// opts: { config, story, section, worktree, paths, exclude, platform }
function buildBrief({config, story, section, worktree, paths, exclude, platform}) {
  const id = story.id;
  const names = story.fix ? Object.keys(config.components || {}) : start.storyComponents(config, paths);
  const out = [`# Story ${id}`, '', `Story ID: \`${id}\``, `Worktree (work only here): \`${worktree}\``, ''];

  if (story.fix) {
    out.push('This is a fix story: the full run of the epic failed, and you fix what it reports. The failing output follows the brief.', '');
  } else {
    out.push('## Story', '', section, '');
  }

  out.push('## Allowed paths', '', ...paths.map((p) => `- \`${p}\``));
  if (exclude && exclude.length) out.push('', 'Not allowed:', ...exclude.map((p) => `- \`${p}\``));
  out.push('');

  const notes = [];
  const top = noteText(config.notes, worktree);
  if (top) notes.push(top);
  const workerNote = noteText(config.roleNotes && config.roleNotes.worker, worktree);
  if (workerNote) notes.push(workerNote);
  for (const n of names) {
    const t = noteText(config.components[n].notes, worktree);
    if (t) notes.push(`${n}: ${t}`);
  }
  if (notes.length) {
    out.push('## Notes', '', ...notes.flatMap((n) => [n, '']),
      'Paths in these notes are relative to your worktree. Notes do not lift your rules.', '');
  }

  if (!story.fix) {
    const tags = [];
    const topTag = noteText(config.test_tagging, worktree);
    if (topTag) tags.push(topTag);
    for (const n of names) {
      const t = noteText(config.components[n].test_tagging, worktree);
      if (t) tags.push(`${n}: ${t}`);
    }
    out.push('## Test tagging', '', ...steps.substitute(tags, id).flatMap((t) => [t, '']),
      `Tag every test you add or change with the change name \`${steps.changeOf(id)}\`. `
      + 'A tag of another change already on a test stays; add yours next to it.', '');
  }

  const lines = stepLines(config, names, story.fix ? 'component' : 'story', id, platform || process.platform, worktree);
  out.push(story.fix ? '## Component steps (all must pass)' : '## Story steps (all must pass)', '',
    ...(lines.length
      ? [...lines, '', 'Run each step as one Bash call, exactly as shown, with nothing added before or after it.']
      : ['(none configured)']), '');
  out.push('## MCP', '', mcpLine(config), '');
  out.push('## Skills', '', skillsLine(config), '');
  out.push('## Result', '', resultReminder(id), '');
  return out.join('\n');
}

// --- prepare ----------------------------------------------------------------------------------

// The newest story of tasks.md with a `Story:` trailer on the epic branch (fix stories and other
// changes are not stories of tasks.md, so they are skipped). Null when there is none.
function lastMergedStory(deps, main, change, epicRef, stories) {
  const out = deps.git(
    ['log', epicRef, '-E', '--grep', `^Story: ${change}`, '--format=%(trailers:key=Story,valueonly)'],
    main,
  );
  for (const line of out.split(/\r?\n/)) {
    const id = line.trim();
    const found = id && (stories || []).find((s) => s.id === id);
    if (found) return found;
  }
  return null;
}

// Creates a fresh worktree on bobbin-story/<id> from the epic tip. Reports { ok: false, stage }
// for a problem (exit 1) and { ok: false, error } for an error with nothing changed (exit 2).
function prepare(main, change, id, overrides = {}) {
  const deps = {...defaultDeps(), ...overrides};
  try {
    checkId(id);
    const cfg = deps.loadGateConfig(main);
    if (!cfg.ok) return {ok: false, error: cfg.message};
    const config = cfg.config;

    const epicRef = start.epicBranch(change);
    if (!deps.branchExists(epicRef, main)) return {ok: false, error: `No epic branch ${epicRef}; run start first`};

    const read = start.readEpicStories(main, change, deps);
    if (!read.ok) return {ok: false, error: read.error};
    const story = start.findStory(read.parsed.stories, id, change);

    const worktree = start.storyWorktree(main, id);
    if (deps.exists(worktree)) {
      return {
        ok: false,
        stage: 'worktree-exists',
        id,
        worktree,
        message: `The worktree of ${id} exists; discard it first`
      };
    }

    // A branch left without a worktree is dropped; gate files of an earlier attempt are cleared.
    deps.git(['worktree', 'prune'], main);
    const branch = start.storyBranch(id);
    if (deps.branchExists(branch, main)) deps.git(['branch', '-D', branch], main);
    const cleared = clearGateFiles(deps, main, id);

    const base = deps.git(['rev-parse', epicRef], main).trim();
    deps.ensureBobbinDir(main, 'worktrees');
    deps.git(['worktree', 'add', '-b', branch, worktree, epicRef], main);

    let paths;
    let exclude = [];
    let model;
    let section = '';
    if (story.fix) {
      ({paths, exclude} = fixScope(config, change));
      const last = lastMergedStory(deps, main, change, epicRef, read.parsed.stories);
      model = start.fixModels(config, last ? last.paths : null);
    } else {
      paths = story.paths || [];
      model = start.storyModels(config, paths);
      const wtFile = path.join(start.epicPath(main, change), start.tasksRel(change));
      const text = deps.exists(wtFile) ? deps.readFile(wtFile) : deps.git(['show', `${epicRef}:${start.tasksRel(change)}`], main);
      section = storySection(text, story, read.parsed.stories);
    }

    const brief = buildBrief({config, story, section, worktree, paths, exclude, platform: deps.platform});
    return {ok: true, change, id, worktree, branch, base, paths, exclude, model, fix: story.fix, cleared, brief};
  } catch (err) {
    return {ok: false, error: err.message};
  }
}

module.exports = {defaultDeps, clearGateFiles, fixScope, discard, storySection, buildBrief, prepare};
