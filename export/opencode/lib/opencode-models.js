'use strict';
// The `opencode:` block of bobbin.yaml: a map from worker roles and model aliases to OpenCode
// references. A role entry is a direct override; an alias entry is the fallback. Only the syntax is
// checked here; whether a model is installed is for the host check.

const modelsLib = require('../generated/lib/models.js');

const FORM = 'provider/model#variant';
const ROLES = ['worker', 'escalator', 'fixer'];

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Splits "provider/model#variant" at the first "/" and the last "#" (the variant is optional,
// and a model ID may contain "/"). Returns {ref, provider, model, variant} with variant null
// when there is none, or null when the value is not a valid reference.
function parseReference(value) {
  if (typeof value !== 'string' || /\s/.test(value)) return null;
  const slash = value.indexOf('/');
  if (slash < 1) return null;
  const provider = value.slice(0, slash);
  const rest = value.slice(slash + 1);
  const hash = rest.lastIndexOf('#');
  const model = hash < 0 ? rest : rest.slice(0, hash);
  const variant = hash < 0 ? null : rest.slice(hash + 1);
  if (model === '' || variant === '') return null;
  return {ref: value, provider, model, variant};
}

// Parses the value of the top-level `opencode` setting. Returns every problem at once:
//   { models: { <role or alias>: {ref, provider, model, variant} }, errors: [{code, message, where}] }
// Only the valid entries are in `models`.
function parseOpencode(value) {
  const models = {};
  const errors = [];
  const error = (code, message, where) => errors.push({code, message, where});
  const done = {models, errors};

  if (value === undefined || value === null) return done;
  if (!isMap(value)) {
    error('bad-opencode', `opencode must be a map such as { models: { worker: ${FORM} } }`, 'opencode');
    return done;
  }
  for (const key of Object.keys(value)) {
    if (key !== 'models') error('bad-opencode', `opencode.${key}: "${key}" is not an OpenCode setting; use models`, `opencode.${key}`);
  }

  const given = value.models;
  if (given === undefined || given === null) return done;
  if (!isMap(given)) {
    error('bad-opencode', `opencode.models must be a map such as { worker: ${FORM} }`, 'opencode.models');
    return done;
  }
  for (const [key, ref] of Object.entries(given)) {
    const where = `opencode.models.${key}`;
    if (!ROLES.includes(key) && !modelsLib.isKnown(key)) {
      const known = [...ROLES, ...modelsLib.ALIASES].join(', ');
      error('unknown-model', `${where}: "${key}" is not a model role or alias (known: ${known})`, where);
      continue;
    }
    const parsed = parseReference(ref);
    if (!parsed) {
      error('bad-model-ref', `${where}: ${JSON.stringify(ref)} is not a model reference; write "${FORM}" without spaces ("#variant" is optional)`, where);
      continue;
    }
    models[key] = parsed;
  }
  return done;
}

module.exports = {parseReference, parseOpencode};
