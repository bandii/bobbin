'use strict';
// Validates the stories of a change's tasks.md (as read by stories.js) against the
// change-planning spec. `validateStories` is pure; `checkChange` reads the change and
// bobbin.yaml from a repository. Both return { ok, errors, warnings, ... } with problems
// shaped { code, message, where } like the config validator.

const fs = require('fs');
const path = require('path');
const { parseStories } = require('./stories.js');
const { isGlob, matchGlob, samplePath } = require('./glob.js');
const { findCycle } = require('./graph.js');
const { pathProblem, checkConfig } = require('./validate-config.js');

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
  const error = (code, message, where) => errors.push({ code, message, where });
  const groups = parsed.stories;

  if (groups.length === 0) {
    error('no-stories', 'tasks.md has no "##" groups; each group is one story', 'tasks.md');
  }

  for (const box of parsed.outside) {
    error('checkbox-outside-group', `The checkbox on line ${box.line} is outside any "##" group; move it into a story`, `line ${box.line}`);
  }

  const seen = new Map();
  for (const g of groups) {
    const name = groupName(g);
    if (!g.paths || g.paths.length === 0) {
      error('missing-paths', `Group ${name} has no "Paths:" line; list the files the story may touch`, name);
    }
    if (!g.key) {
      if (groups.length > 1) {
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

  return { ok: errors.length === 0, errors, warnings };
}

// Reads openspec/changes/<change>/tasks.md and bobbin.yaml and validates both.
function checkChange(repoRoot, change, opts = {}) {
  const fail = (code, message, where) => ({ ok: false, errors: [{ code, message, where }], warnings: [], stories: null, config: null });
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
    return { ok: false, errors: cfg.errors, warnings: cfg.warnings, stories: null, config: null };
  }

  const parsed = parseStories(change, fs.readFileSync(tasksFile, 'utf8'));
  const result = validateStories(parsed, { components: cfg.config.components });
  return {
    ok: result.ok,
    errors: result.errors,
    warnings: [...cfg.warnings, ...result.warnings],
    stories: parsed.stories,
    config: cfg.config,
  };
}

module.exports = { validateStories, checkChange, insideComponents };
