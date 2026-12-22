'use strict';
// Skills: where the OpenSpec skills of Claude Code are installed (the repository or the user's
// home), and helpers for the `skills` setting in bobbin.yaml (which skills a worker may call).

const fs = require('fs');
const path = require('path');
const {claudeDir} = require('./claude-dir.js');

const SKILLS = { propose: 'openspec-propose', archive: 'openspec-archive-change' };

// `env` is read for CLAUDE_CONFIG_DIR, which moves the user's folder but not the repository's.
function skillsInstalled(repo, home, env = process.env) {
  const dirs = [path.join(repo, '.claude', 'skills'), path.join(claudeDir({env, home}), 'skills')];
  const has = (name) => dirs.some((d) => fs.existsSync(path.join(d, name, 'SKILL.md')));
  return { propose: has(SKILLS.propose), archive: has(SKILLS.archive) };
}

const BOBBIN_PREFIX = 'bobbin:';

const isBobbinSkill = (name) => typeof name === 'string' && name.startsWith(BOBBIN_PREFIX);

function isAllowed(list, name) {
  if (typeof name !== 'string' || name === '') return false;
  if (isBobbinSkill(name)) return false;
  if (!Array.isArray(list)) return false;
  return list.includes(name);
}

const permissionRules = (list) => (Array.isArray(list) ? list.map((name) => `Skill(${name})`) : []);

module.exports = { SKILLS, skillsInstalled, isBobbinSkill, isAllowed, permissionRules };
