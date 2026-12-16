'use strict';
// Loads bobbin.yaml from a repo root with the bundled YAML parser. Never throws for a missing or
// broken file; schema validation is the project-config validator's job, not this loader's.

const fs = require('fs');
const path = require('path');
const yaml = require('./vendor/js-yaml.js');

const CONFIG_FILE = 'bobbin.yaml';

function parseConfig(text) {
  try {
    const data = yaml.load(text);
    return { status: 'ok', data: data == null ? {} : data };
  } catch (err) {
    const line = err && err.mark && typeof err.mark.line === 'number' ? err.mark.line + 1 : null;
    const message = (err && (err.reason || err.message)) || String(err);
    return { status: 'invalid', line, message };
  }
}

function loadConfig(repoRoot) {
  const file = path.join(repoRoot, CONFIG_FILE);
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return { status: 'missing', file };
    return { status: 'invalid', file, line: null, message: err.message };
  }
  return { file, ...parseConfig(text) };
}

module.exports = { CONFIG_FILE, parseConfig, loadConfig };
