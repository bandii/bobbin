'use strict';
// The .bobbin/ scratch folder. Whatever creates it first also writes .bobbin/.gitignore with "*",
// so git ignores the folder without touching the user's .gitignore.

const fs = require('fs');
const path = require('path');

const DIR = '.bobbin';

function ensureBobbinDir(repoRoot, ...sub) {
  const root = path.join(repoRoot, DIR);
  fs.mkdirSync(root, { recursive: true });
  const ignore = path.join(root, '.gitignore');
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, '*\n');
  const target = path.join(root, ...sub);
  if (sub.length) fs.mkdirSync(target, { recursive: true });
  return target;
}

module.exports = { DIR, ensureBobbinDir };
