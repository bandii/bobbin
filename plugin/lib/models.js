'use strict';
// Reads plugin/models.json: Claude Code model aliases ordered from weakest to strongest.

const fs = require('fs');
const path = require('path');

const MODELS_FILE = path.join(__dirname, '..', 'models.json');

let cache = null;

function loadModels(file = MODELS_FILE) {
  if (file === MODELS_FILE && cache) return cache;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (file === MODELS_FILE) cache = data;
  return data;
}

function aliases(models = loadModels()) {
  return models.models.map((m) => m.alias);
}

function isKnown(alias, models = loadModels()) {
  return aliases(models).includes(alias);
}

// Position in the list, 0 = weakest. -1 for an unknown alias.
function rank(alias, models = loadModels()) {
  return aliases(models).indexOf(alias);
}

// The stronger of two known aliases (the one listed later). Throws on an unknown alias.
function stronger(a, b, models = loadModels()) {
  const ra = rank(a, models);
  const rb = rank(b, models);
  if (ra < 0) throw new Error(`Unknown model alias: ${a}`);
  if (rb < 0) throw new Error(`Unknown model alias: ${b}`);
  return rb > ra ? b : a;
}

function prices(alias, models = loadModels()) {
  const m = models.models.find((x) => x.alias === alias);
  return m ? m.prices : null;
}

module.exports = { MODELS_FILE, loadModels, aliases, isKnown, rank, stronger, prices };
