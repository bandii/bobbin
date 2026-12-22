'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  SKILLS,
  skillsInstalled,
  isBobbinSkill,
  isAllowed,
  permissionRules,
} = require('../../plugin/lib/skills.js');

test('@worker-skills isAllowed accepts a listed name', () => {
  assert.equal(isAllowed(['db-migration'], 'db-migration'), true);
});

test('@worker-skills isAllowed rejects a name that is not listed', () => {
  assert.equal(isAllowed(['db-migration'], 'ce-commit'), false);
});

test('@worker-skills isAllowed rejects Bobbin skills even when listed', () => {
  assert.equal(isAllowed(['bobbin:report'], 'bobbin:report'), false);
  assert.equal(isBobbinSkill('bobbin:run'), true);
  assert.equal(isBobbinSkill('db-migration'), false);
});

test('@worker-skills isAllowed rejects bad lists and names', () => {
  assert.equal(isAllowed([], 'x'), false);
  assert.equal(isAllowed(null, 'x'), false);
  assert.equal(isAllowed(['x'], undefined), false);
  assert.equal(isAllowed(['x'], ''), false);
});

test('@worker-skills skillsInstalled looks in CLAUDE_CONFIG_DIR instead of the home folder', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-skills-env-'));
  try {
    const repo = path.join(tmp, 'repo');
    const home = path.join(tmp, 'home');
    const custom = path.join(tmp, 'elsewhere');
    for (const name of [SKILLS.propose, SKILLS.archive]) {
      const dir = path.join(custom, 'skills', name);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'SKILL.md'), '# skill\n');
    }
    const env = { CLAUDE_CONFIG_DIR: custom };
    assert.deepEqual(skillsInstalled(repo, home, env), { propose: true, archive: true });
    assert.deepEqual(skillsInstalled(repo, home, {}), { propose: false, archive: false });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('@worker-skills permissionRules wraps each name in Skill()', () => {
  assert.deepEqual(permissionRules(['a', 'p:b']), ['Skill(a)', 'Skill(p:b)']);
});

test('@worker-skills skillsInstalled still sits next to the skills setting helpers', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-skills-'));
  try {
    const repo = path.join(tmp, 'repo');
    const home = path.join(tmp, 'home');
    assert.deepEqual(skillsInstalled(repo, home, {}), { propose: false, archive: false });
    const write = (root, name) => {
      const dir = path.join(root, '.claude', 'skills', name);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'SKILL.md'), '# skill\n');
    };
    write(repo, SKILLS.propose);
    write(home, SKILLS.archive);
    assert.deepEqual(skillsInstalled(repo, home, {}), { propose: true, archive: true });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
