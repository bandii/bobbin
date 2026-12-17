'use strict';
// archive-gate logic (UserPromptSubmit). Recognizes OpenSpec archive prompts and lists what
// keeps a change run by Bobbin from being archived. Behavior: openspec/specs/archive-gate/spec.md.

const fs = require('fs');
const path = require('path');
const { parseStories } = require('./stories.js');
const { DIR } = require('./bobbin-dir.js');
const gitLib = require('./git.js');

const ENTRY = /^\/(openspec-archive-change|opsx:archive|opsx-archive)(?=\s|$)\s*(\S*)/;
const CHANGE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

// null for a prompt that is not an archive; otherwise { change } (null when none is named).
function parseArchivePrompt(prompt) {
  if (typeof prompt !== 'string') return null;
  const m = ENTRY.exec(prompt.trim());
  if (!m) return null;
  const token = m[2].replace(/^["'`]|["'`]$/g, '');
  return { change: CHANGE_NAME.test(token) ? token : null };
}

// Problems that block archiving `change`, as plain-language lines. Throws when git or the
// change files cannot be read.
function checkArchive(cwd, change) {
  const repo = gitLib.topLevel(cwd);
  const main = gitLib.mainCheckout(cwd);
  const changeDir = path.join(repo, 'openspec', 'changes', change);
  if (!fs.existsSync(changeDir)) throw new Error(`change "${change}" not found in openspec/changes/`);
  const tasksFile = path.join(changeDir, 'tasks.md');
  const epic = `bobbin/${change}`;
  const epicExists = gitLib.branchExists(epic, repo);

  let stories = [];
  if (fs.existsSync(tasksFile)) {
    stories = parseStories(change, fs.readFileSync(tasksFile, 'utf8')).stories;
  } else if (epicExists) {
    throw new Error(`change "${change}" has an epic branch ${epic} but no tasks.md`);
  }
  const managed = epicExists || stories.some((s) => s.key || (s.paths && s.paths.length));
  if (!managed) return [];

  const problems = [];
  const label = (s) => s.id || `"## ${s.heading}"`;
  const unticked = stories.filter((s) => s.tasks.some((t) => !t.done));
  if (unticked.length) {
    problems.push(`story ${unticked.map(label).join(', ')} ${unticked.length === 1 ? 'has' : 'have'} unticked tasks in tasks.md`);
  }
  const running = stories.filter((s) => s.id && fs.existsSync(path.join(main, DIR, 'worktrees', s.id)));
  if (running.length) {
    problems.push(`story ${running.map(label).join(', ')} still ${running.length === 1 ? 'has a worktree' : 'have worktrees'} in ${DIR}/worktrees/ (a run is active or was interrupted)`);
  }
  if (epicExists && !gitLib.isMerged(epic, repo)) {
    problems.push(`branch ${epic} is not merged into the current branch; merge it first (if it was merged by squash, delete it with \`git branch -D ${epic}\`)`);
  }
  return problems;
}

function activeChanges(cwd) {
  const dir = path.join(gitLib.topLevel(cwd), 'openspec', 'changes');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== 'archive')
    .map((e) => e.name)
    .sort();
}

// The decision for one prompt: { allow: true } or { block: true, reason }.
function decideArchive(prompt, cwd) {
  const parsed = parseArchivePrompt(prompt);
  if (!parsed) return { allow: true };
  if (parsed.change) {
    const problems = checkArchive(cwd, parsed.change);
    if (!problems.length) return { allow: true };
    return {
      block: true,
      reason: `archive-gate: change "${parsed.change}" is not finished by its Bobbin run, so it cannot be archived yet:\n${problems.map((p) => `- ${p}`).join('\n')}`,
    };
  }
  const unfinished = [];
  for (const change of activeChanges(cwd)) {
    const problems = checkArchive(cwd, change);
    if (problems.length) unfinished.push(`- ${change}: ${problems.join('; ')}`);
  }
  if (!unfinished.length) return { allow: true };
  return {
    block: true,
    reason: `archive-gate: these changes have unfinished Bobbin runs:\n${unfinished.join('\n')}\nName the change to archive: /openspec-archive-change <change>`,
  };
}

module.exports = { parseArchivePrompt, checkArchive, activeChanges, decideArchive };
