'use strict';
// Stages the whole OpenCode package in a new temporary folder, with a fresh copy of the shared code,
// so tests that run in parallel never write to export/opencode/generated/.
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXPORT = path.join(__dirname, '..', '..', '..', 'export', 'opencode');
const {copyShared} = require(path.join(EXPORT, 'scripts', 'prepack.js'));

// Returns the folder. The caller removes it.
function stage() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-stage-'));
  const {files} = JSON.parse(fs.readFileSync(path.join(EXPORT, 'package.json'), 'utf8'));
  // npm always packs the manifest, the readme and the license.
  for (const name of ['package.json', 'README.md', 'LICENSE', ...files]) {
    const from = path.join(EXPORT, name);
    if (name !== 'generated' && fs.existsSync(from)) fs.cpSync(from, path.join(dir, name), {recursive: true});
  }
  copyShared(dir);
  return dir;
}

module.exports = {stage};
