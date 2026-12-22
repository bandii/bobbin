'use strict';
// Validates the stories of a change's tasks.md (as read by stories.js) against the
// change-planning spec. `validateStories` is pure; `checkChange` reads the change and
// bobbin.yaml from a repository. Both return { ok, errors, warnings, ... } with problems
// shaped { code, message, where } like the config validator.

const fs = require('fs');
const path = require('path');
const {parseStories} = require('./stories.js');
const {isGlob, matchGlob, samplePath} = require('./glob.js');
const {findCycle} = require('./graph.js');
const {pathProblem, checkConfig} = require('./validate-config.js');

const KEY = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// Fix stories get IDs `<change>.fix-<n>` (epic-lock), so planned stories may not use that key.
const RESERVED_KEY = /^fix-\d+$/;

function groupName(g) {
  return `"## ${g.heading}" (line ${g.line})`;
}

// Whether a story path lies inside some component's paths (see design: sample-path check).
function insideComponents(storyPath, components) {
  const probe = isGlob(storyPath) ? samplePath(storyPath) : storyPath;
  return Object.values(components).some((c) =>
    (c.paths || []).some((g) => !pathProblem(g) && matchGlob(g, probe)),
  );
}

// `components` is the components map of a validated bobbin.yaml; null skips the path check.
function validateStories(parsed, opts = {}) {
  const components = opts.components === undefined ? null : opts.components;
  const errors = [];
  const warnings = [];
  const error = (code, message, where) => errors.push({code, message, where});
  const groups = parsed.stories;

  if (groups.length === 0) {
    error('no-stories', 'tasks.md has no "##" groups; each group is one story', 'tasks.md');
  }

  for (const box of parsed.outside) {
    error('checkbox-outside-group', `The checkbox on line ${box.line} is outside any "##" group; move it into a story`, `line ${box.line}`);
  }

  // A group with no Story line, no Paths line and no checkbox is a section of notes. It gets
  // one error of its own and does not count as a story.
  const isNotes = (g) => g.key === null && g.paths === null && g.tasks.length === 0;
  const storyCount = groups.filter((g) => !isNotes(g)).length;

  const seen = new Map();
  for (const g of groups) {
    const name = groupName(g);
    if (isNotes(g)) {
      error(
        'not-a-story',
        `Group ${name} is not a story: it has no "Story:" line, no "Paths:" line and no checkboxes. Move its notes to design.md and remove the heading`,
        name,
      );
      continue;
    }
    if (!g.paths || g.paths.length === 0) {
      error('missing-paths', `Group ${name} has no "Paths:" line; list the files the story may touch`, name);
    }
    if (!g.key) {
      if (storyCount > 1) {
        error('missing-story', `Group ${name} has no "Story:" line; a change with several groups needs a key for each`, name);
      }
    } else if (!KEY.test(g.key)) {
      error('bad-key', `Group ${name}: story key "${g.key}" may only use lowercase letters, digits and single hyphens`, name);
    } else if (RESERVED_KEY.test(g.key)) {
      error('reserved-key', `Group ${name}: story key "${g.key}" is reserved for the conductor's fix stories; choose another key`, name);
    } else if (seen.has(g.key)) {
      error('duplicate-key', `Group ${name} repeats story key "${g.key}" from ${groupName(seen.get(g.key))}`, name);
    } else {
      seen.set(g.key, g);
    }
  }

  for (const g of groups) {
    for (const dep of g.depends) {
      if (!seen.has(dep)) {
        error('unknown-depends', `Group ${groupName(g)} depends on "${dep}", which is not a story key in this change`, groupName(g));
      }
    }
  }

  const keys = [...seen.keys()];
  const cycle = findCycle(keys, (k) => seen.get(k).depends);
  if (cycle) error('story-cycle', `Stories depend on each other in a cycle: ${cycle.join(' -> ')}`, 'Depends');

  for (const g of groups) {
    const label = g.id || g.key || groupName(g);
    for (const p of g.paths || []) {
      const problem = pathProblem(p);
      if (problem) {
        error('bad-story-path', `Story ${label}: path "${p}" ${problem}`, groupName(g));
      } else if (components && !insideComponents(p, components)) {
        error(
          'path-outside-components',
          `Story ${label}: path "${p}" lies in no component of bobbin.yaml; change the path or add a component`,
          groupName(g),
        );
      }
    }
  }

  return {ok: errors.length === 0, errors, warnings};
}

// Reads openspec/changes/<change>/tasks.md and bobbin.yaml and validates both.
function checkChange(repoRoot, change, opts = {}) {
  const fail = (code, message, where) => ({
    ok: false,
    errors: [{code, message, where}],
    warnings: [],
    stories: null,
    config: null
  });
  if (typeof change !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(change)) {
    return fail('bad-change-name', `"${change}" is not a change name`, 'change');
  }
  const changeDir = path.join(repoRoot, 'openspec', 'changes', change);
  if (!fs.existsSync(changeDir)) {
    return fail('change-missing', `Change "${change}" not found in openspec/changes/`, `openspec/changes/${change}`);
  }
  const tasksFile = path.join(changeDir, 'tasks.md');
  if (!fs.existsSync(tasksFile)) {
    return fail('tasks-missing', `Change "${change}" has no tasks.md`, `openspec/changes/${change}/tasks.md`);
  }

  const cfg = checkConfig(repoRoot, opts);
  if (!cfg.ok) {
    return {ok: false, errors: cfg.errors, warnings: cfg.warnings, stories: null, config: null};
  }

  const parsed = parseStories(change, fs.readFileSync(tasksFile, 'utf8'));
  const result = validateStories(parsed, {components: cfg.config.components});
  return {
    ok: result.ok,
    errors: result.errors,
    warnings: [...cfg.warnings, ...result.warnings],
    stories: parsed.stories,
    config: cfg.config,
  };
}

const IGNORED_LINE = /^(#{1,2}\s|(Story|Paths|Depends|Acceptance):)/i;
const BOX_LINE = /^[-*+]\s+\[([^\]]*)\]\s?(.*)$/;
const NUMBER_PREFIX = /^\d+(?:\.\d+)*\.?\s+/;

// Lines of a tasks.md that the kept-lines check protects, as { key, line, text }: `key` is the
// normalized form that is compared, `text` the trimmed line as written.
function protectedLines(markdown) {
  const out = [];
  String(markdown).split(/\r?\n/).forEach((raw, i) => {
    const text = raw.trim();
    if (!text || IGNORED_LINE.test(text)) return;
    const box = BOX_LINE.exec(text);
    const key = box
      ? `[${box[1].trim().toLowerCase() === 'x' ? 'x' : ' '}] ${box[2].trim().replace(NUMBER_PREFIX, '')}`
      : text;
    out.push({key, line: i + 1, text});
  });
  return out;
}

// Which content lines of the old tasks.md survive in the new one (multiset comparison, see
// change-planning design Decision 3). `missing` fails the check; `added` is only reported.
function compareTaskLines(beforeMd, afterMd) {
  const before = protectedLines(beforeMd);
  const after = protectedLines(afterMd);
  const diff = (from, against) => {
    const left = new Map();
    for (const l of against) left.set(l.key, (left.get(l.key) || 0) + 1);
    const rest = [];
    for (const l of from) {
      const n = left.get(l.key) || 0;
      if (n > 0) left.set(l.key, n - 1);
      else rest.push({line: l.line, text: l.text});
    }
    return rest;
  };
  const missing = diff(before, after);
  return {ok: missing.length === 0, missing, added: diff(after, before)};
}

module.exports = {validateStories, checkChange, insideComponents, compareTaskLines};
