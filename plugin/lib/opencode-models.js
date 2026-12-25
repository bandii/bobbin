'use strict';
// The `opencode:` block of bobbin.yaml: a map from model aliases to OpenCode references.
// Only the syntax is checked here; whether a model is installed is for the OpenCode host.
// Claude Code never resolves this map.

const modelsLib = require('./models.js');

const FORM = 'provider/model#variant';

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
//   { models: { <alias>: {ref, provider, model, variant} }, errors: [{code, message, where}] }
// Only the valid entries are in `models`.
function parseOpencode(value) {
  const models = {};
  const errors = [];
  const error = (code, message, where) => errors.push({code, message, where});
  const done = {models, errors};

  if (value === undefined || value === null) return done;
  if (!isMap(value)) {
    error('bad-opencode', `opencode must be a map such as { models: { sonnet: ${FORM} } }`, 'opencode');
    return done;
  }
  for (const key of Object.keys(value)) {
    if (key !== 'models') error('bad-opencode', `opencode.${key}: "${key}" is not an OpenCode setting; use models`, `opencode.${key}`);
  }

  const given = value.models;
  if (given === undefined || given === null) return done;
  if (!isMap(given)) {
    error('bad-opencode', `opencode.models must be a map such as { sonnet: ${FORM} }`, 'opencode.models');
    return done;
  }
  for (const [alias, ref] of Object.entries(given)) {
    const where = `opencode.models.${alias}`;
    if (!modelsLib.isKnown(alias)) {
      const known = modelsLib.ALIASES.join(', ');
      error('unknown-model', `${where}: "${alias}" is not a known model alias (known: ${known})`, where);
      continue;
    }
    const parsed = parseReference(ref);
    if (!parsed) {
      error('bad-model-ref', `${where}: ${JSON.stringify(ref)} is not a model reference; write "${FORM}" without spaces ("#variant" is optional)`, where);
      continue;
    }
    models[alias] = parsed;
  }
  return done;
}

module.exports = {parseReference, parseOpencode};
