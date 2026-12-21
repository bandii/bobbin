'use strict';
// Where the OpenSpec skills of Claude Code are installed: the repository or the user's home.

const fs = require('fs');
const path = require('path');

const SKILLS = { propose: 'openspec-propose', archive: 'openspec-archive-change' };

function skillsInstalled(repo, home) {
  const dirs = [path.join(repo, '.claude', 'skills'), path.join(home, '.claude', 'skills')];
  const has = (name) => dirs.some((d) => fs.existsSync(path.join(d, name, 'SKILL.md')));
  return { propose: has(SKILLS.propose), archive: has(SKILLS.archive) };
}

module.exports = { SKILLS, skillsInstalled };
