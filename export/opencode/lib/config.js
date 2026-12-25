'use strict';
// The bobbin.yaml reader of OpenCode: the shared checks, plus the `opencode:` settings, which only this
// package understands. Every other file of the package reads bobbin.yaml through this one.
const shared = require('../generated/lib/validate-config.js');
const {loadConfig} = require('../generated/lib/config.js');
const {parseOpencode} = require('./opencode-models.js');

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// A shared error about an OpenCode setting. This reader replaces it, so none is reported twice.
const aboutOpencode = (e) => e.code === 'component-opencode' || e.where === 'opencode'
  || e.where.startsWith('opencode.');

// The same result as the shared checkConfig, with `config.opencode` and the OpenCode errors of this
// package. `opts` are those of the shared function.
function checkConfig(repoRoot, opts) {
  const result = shared.checkConfig(repoRoot, opts);
  // A missing or unreadable file has no settings to check.
  if (!result.config) return result;
  const {data} = loadConfig(repoRoot);
  const {models, errors: own} = parseOpencode(data.opencode);
  for (const [name, component] of Object.entries(isMap(data.components) ? data.components : {})) {
    if (!isMap(component) || !Object.hasOwn(component, 'opencode')) continue;
    own.push({
      code: 'component-opencode',
      message: `Component "${name}": OpenCode model references are top-level only; move them to the top-level "opencode.models"`,
      where: `components.${name}.opencode`,
    });
  }
  const errors = [...result.errors.filter((e) => !aboutOpencode(e)), ...own];
  return {...result, ok: errors.length === 0, errors, config: {...result.config, opencode: {models}}};
}

module.exports = {checkConfig};
