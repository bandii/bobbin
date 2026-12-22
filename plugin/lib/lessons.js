'use strict';
// Parked lessons: lines the conductor drafted and the human has not answered yet. They live in
// .bobbin/lessons/<change>.md of the main checkout, one line each:
//   - [<topic>] <text> (<change>, <YYYY-MM-DD>)
// Behavior: openspec/changes/lessons-learned (design.md decision 4).

const fs = require('fs');
const path = require('path');
const {DIR, ensureBobbinDir} = require('./bobbin-dir.js');
const {matchGlob} = require('./glob.js');
const {checkConfig} = require('./validate-config.js');

const MEMO = 'openspec/lessons.md';

const parkedPath = (main, change) => path.join(main, DIR, 'lessons', `${change}.md`);

const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// The parked lines of the change; [] when there is no file.
function readParked(main, change) {
  let text;
  try {
    text = fs.readFileSync(parkedPath(main, change), 'utf8');
  } catch {
    return [];
  }
  return text.split(/\r?\n/).filter((l) => l.trim());
}

// Adds one line and returns it. opts.date overrides the date of the day (tests).
function park(main, change, topic, text, opts = {}) {
  const line = `- [${topic}] ${text} (${change}, ${opts.date || today()})`;
  ensureBobbinDir(main, 'lessons');
  fs.appendFileSync(parkedPath(main, change), `${line}\n`);
  return line;
}

// Removes the parked file; safe when it is missing.
function clear(main, change) {
  fs.rmSync(parkedPath(main, change), {force: true});
}

// Does a component of bobbin.yaml own openspec/lessons.md? null when the config is invalid.
function owned(main, overrides = {}) {
  const cfg = (overrides.checkConfig || checkConfig)(main);
  if (!cfg.ok) return null;
  return Object.values(cfg.config.components || {}).some((c) => (c.paths || []).some((g) => matchGlob(g, MEMO)));
}

module.exports = {MEMO, parkedPath, readParked, park, clear, owned};
