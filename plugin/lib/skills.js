'use strict';
// Helpers for the `skills` setting in bobbin.yaml: which skills a worker may call.

const BOBBIN_PREFIX = 'bobbin:';

const isBobbinSkill = (name) => typeof name === 'string' && name.startsWith(BOBBIN_PREFIX);

function isAllowed(list, name) {
  if (typeof name !== 'string' || name === '') return false;
  if (isBobbinSkill(name)) return false;
  if (!Array.isArray(list)) return false;
  return list.includes(name);
}

const permissionRules = (list) => (Array.isArray(list) ? list.map((name) => `Skill(${name})`) : []);

module.exports = { isBobbinSkill, isAllowed, permissionRules };
