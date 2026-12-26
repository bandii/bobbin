'use strict';
// Next step of a change for /bobbin:go. Read-only: it looks at git, tasks.md and the skill
// folders and changes nothing. Behavior: openspec/specs/guided-flow/spec.md.

const fs = require('fs');
const os = require('os');
const path = require('path');
const {parseStories} = require('./stories.js');
const {checkChange} = require('./validate-stories.js');
const {checkConfig} = require('./validate-config.js');
const {checkArchive, activeChanges} = require('./archive.js');
const gitLib = require('./git.js');

const {skillsInstalled} = require('./skills.js');
const {readParked} = require('./lessons.js');
const {pauseLine} = require('./pause.js');

const REPORT_FILE = 'bobbin-report.md';

// Whether the tasks of a tasks.md text are all ticked: { any, unticked }.
function taskState(markdown) {
  const parsed = parseStories('x', markdown);
  const tasks = [...parsed.outside, ...parsed.stories.flatMap((s) => s.tasks)];
  return {any: tasks.length > 0, unticked: tasks.some((t) => !t.done)};
}

// tasks.md of the epic branch, or null when the branch has none.
function epicTasks(repo, change) {
  try {
    return gitLib.git(['show', `bobbin/${change}:openspec/changes/${change}/tasks.md`], repo);
  } catch (err) {
    return null;
  }
}

function archivedFolder(repo, change) {
  const dir = path.join(repo, 'openspec', 'changes', 'archive');
  if (!fs.existsSync(dir)) return null;
  const re = /^\d{4}-\d{2}-\d{2}-(.+)$/;
  const hit = fs.readdirSync(dir, {withFileTypes: true})
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort()
    .reverse()
    .find((n) => {
      const m = re.exec(n);
      return m && m[1] === change;
    });
  return hit ? `openspec/changes/archive/${hit}` : null;
}

// options: { home, env }. `home` is the home folder to look for skills in (default: the user's
// home); `env` is read for CLAUDE_CONFIG_DIR, which moves the user's Claude Code folder.
function nextStep(cwd, change, options = {}) {
  const home = options.home || os.homedir();
  const env = options.env || process.env;
  const repo = gitLib.topLevel(cwd);
  const epicName = `bobbin/${change}`;
  const exists = gitLib.branchExists(epicName, repo);
  const epic = {exists, merged: exists ? gitLib.isMerged(epicName, repo) : false};
  const result = {found: 'active', change, step: null, epic};
  const withSkills = (step) => ({...result, step, skills: skillsInstalled(repo, home, env)});

  const changeDir = path.join(repo, 'openspec', 'changes', change);
  if (!fs.existsSync(changeDir) || change === 'archive') {
    const archivedAs = archivedFolder(repo, change);
    if (archivedAs) return {...result, found: 'archived', archivedAs};
    return {...result, found: 'unknown'};
  }

  result.parkedLessons = readParked(repo, change); // active changes only

  const tasksFile = path.join(changeDir, 'tasks.md');
  if (!fs.existsSync(tasksFile)) return withSkills('propose'); // 1

  const cfg = checkConfig(repo);
  if (!cfg.ok) return {...result, step: 'config', errors: cfg.errors}; // 2

  // A finished change (every box ticked) runs no more stories, so a story path that
  // left bobbin.yaml after the run must not hold back its archive.
  const checkoutOpen = taskState(fs.readFileSync(tasksFile, 'utf8')).unticked;
  const checked = checkChange(repo, change);
  const errors = checkoutOpen
    ? checked.errors
    : checked.errors.filter((e) => e.code !== 'path-outside-components');
  if (!checked.ok && errors.length) return {...result, step: 'stories', errors}; // 2

  const prefix = `openspec/changes/${change}/`;
  // The saved report goes into the commit of the archive; it does not send the flow back here.
  const uncommitted = gitLib.changedFiles(repo)
    .filter((f) => f.startsWith(prefix) && f !== `${prefix}${REPORT_FILE}`);
  const pause = (step) => ({...result, step, pauseLine: pauseLine(step, change, cfg.config.compact)});
  const savedReport = () => fs.existsSync(path.join(changeDir, REPORT_FILE));
  if (uncommitted.length) return {...pause('commit'), uncommitted}; // 3

  if (exists && !epic.merged) {
    const md = epicTasks(repo, change);
    if (md !== null) {
      const onEpic = taskState(md);
      if (onEpic.unticked) return {...result, step: 'run', resume: true}; // 4
      if (onEpic.any && checkoutOpen) return {...pause('review'), savedReport: savedReport()}; // 5
    }
  }
  if (checkoutOpen) return {...result, step: 'run', resume: exists}; // 6

  const problems = checkArchive(repo, change);
  if (problems.length) return {...result, step: 'archive-blocked', problems}; // 7
  return {...withSkills('archive'), savedReport: savedReport()}; // 8
}

// [{ change, step }] for every active change.
function listChanges(cwd, options = {}) {
  return activeChanges(cwd).map((change) => ({change, step: nextStep(cwd, change, options).step}));
}

module.exports = {nextStep, listChanges};
