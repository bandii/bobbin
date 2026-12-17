'use strict';
// archive-gate logic (UserPromptSubmit). Recognizes OpenSpec archive prompts and lists what
// keeps a change from being archived; every change is a Bobbin change.
// Behavior: openspec/specs/archive-gate/spec.md.

const fs = require('fs');
const path = require('path');
const { parseStories } = require('./stories.js');
const { validateStories } = require('./validate-stories.js');
const { DIR } = require('./bobbin-dir.js');
const gitLib = require('./git.js');

const ENTRY = /^\/(openspec-archive-change|opsx:archive|opsx-archive)(?=\s|$)\s*(\S*)/;
const CHANGE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

// null for a prompt that is not an archive; otherwise { change, command }: the change is null
// when none is named, and the command is the one the user typed (for hints).
function parseArchivePrompt(prompt) {
  if (typeof prompt !== 'string') return null;
  const m = ENTRY.exec(prompt.trim());
  if (!m) return null;
  const token = m[2].replace(/^["'`]|["'`]$/g, '');
  return { change: CHANGE_NAME.test(token) ? token : null, command: `/${m[1]}` };
}

// Leftover worktrees of the change's stories and fix stories: `<change>` (single-story change)
// and `<change>.<anything>`. The "." keeps change "add" from matching "add-upload.parser".
function leftoverWorktrees(main, change) {
  const dir = path.join(main, DIR, 'worktrees');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && (e.name === change || e.name.startsWith(`${change}.`)))
    .map((e) => e.name)
    .sort();
}

// Problems that block archiving `change`, as plain-language lines. Every change is a Bobbin
// change: it needs valid stories, all ticked, no leftover worktree, and a merged or absent epic
// branch. Throws when git or the change folder cannot be read.
function checkArchive(cwd, change) {
  const repo = gitLib.topLevel(cwd);
  const main = gitLib.mainCheckout(cwd);
  const changeDir = path.join(repo, 'openspec', 'changes', change);
  if (!fs.existsSync(changeDir)) throw new Error(`change "${change}" not found in openspec/changes/`);
  const tasksFile = path.join(changeDir, 'tasks.md');
  const epic = `bobbin/${change}`;
  const problems = [];

  let stories = [];
  if (!fs.existsSync(tasksFile)) {
    problems.push(`change "${change}" has no tasks.md, so it is not planned yet; run /bobbin:go ${change}`);
  } else {
    const parsed = parseStories(change, fs.readFileSync(tasksFile, 'utf8'));
    stories = parsed.stories;
    const format = validateStories(parsed, { components: null });
    if (!format.ok) {
      problems.push(`tasks.md does not have valid Bobbin stories; run /bobbin:go ${change} to add them:\n${format.errors.map((e) => `    ${e.message}`).join('\n')}`);
    }
  }

  const label = (s) => s.id || `"## ${s.heading}"`;
  const unticked = stories.filter((s) => s.tasks.some((t) => !t.done));
  if (unticked.length) {
    problems.push(`story ${unticked.map(label).join(', ')} ${unticked.length === 1 ? 'has' : 'have'} unticked tasks in tasks.md`);
  }
  const running = leftoverWorktrees(main, change);
  if (running.length) {
    problems.push(`story ${running.join(', ')} still ${running.length === 1 ? 'has a worktree' : 'have worktrees'} in ${DIR}/worktrees/ (a run is active or was interrupted)`);
  }
  if (gitLib.branchExists(epic, repo) && !gitLib.isMerged(epic, repo)) {
    problems.push(`branch ${epic} is not merged into the current branch; merge it first. If it was merged by squash, remove the epic worktree (\`git worktree remove ${DIR}/epics/${change}\`) and delete the branch (\`git branch -D ${epic}\`)`);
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

function blockFor(change, problems) {
  return {
    block: true,
    reason: `archive-gate: change "${change}" is not finished by its Bobbin run, so it cannot be archived yet:\n${problems.map((p) => `- ${p}`).join('\n')}`,
  };
}

// The decision for one prompt: { allow: true } or { block: true, reason }.
function decideArchive(prompt, cwd) {
  const parsed = parseArchivePrompt(prompt);
  if (!parsed) return { allow: true };
  let change = parsed.change;
  if (!change) {
    const active = activeChanges(cwd);
    if (active.length === 0) return { allow: true };
    if (active.length > 1) {
      return {
        block: true,
        reason: `archive-gate: several changes are active:\n${active.map((c) => `- ${c}`).join('\n')}\nName the change to archive: ${parsed.command} <change>`,
      };
    }
    change = active[0];
  }
  const problems = checkArchive(cwd, change);
  return problems.length ? blockFor(change, problems) : { allow: true };
}

module.exports = { parseArchivePrompt, checkArchive, activeChanges, leftoverWorktrees, decideArchive };
