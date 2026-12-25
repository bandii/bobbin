'use strict';
// Runs before `npm pack` and `npm publish`: copies the shared code of plugin/ into generated/,
// unchanged and in the same layout. Behavior: design decision 2 of add-opencode-support.

const fs = require('fs');
const path = require('path');

const PACKAGE = path.join(__dirname, '..');
const PLUGIN = path.join(PACKAGE, '..', '..', 'plugin');
const SHARED = ['lib', 'scripts', 'tested-versions.json'];

const version = (file) => JSON.parse(fs.readFileSync(file, 'utf8')).version;

// Writes <target>/generated, after removing what was there. Nothing changes when the versions differ.
function copyShared(target, {plugin = PLUGIN, manifest = path.join(PACKAGE, 'package.json')} = {}) {
  const own = version(manifest);
  const claude = version(path.join(plugin, '.claude-plugin', 'plugin.json'));
  if (own !== claude) {
    throw new Error(`version mismatch: package.json has ${own}, plugin/.claude-plugin/plugin.json has ${claude}`);
  }
  const generated = path.join(target, 'generated');
  fs.rmSync(generated, {recursive: true, force: true});
  fs.mkdirSync(generated, {recursive: true});
  for (const name of SHARED) {
    fs.cpSync(path.join(plugin, name), path.join(generated, name), {recursive: true});
  }
}

module.exports = {copyShared};

if (require.main === module) {
  try {
    copyShared(PACKAGE);
  } catch (err) {
    process.stderr.write(`prepack: ${err.message}\n`);
    process.exitCode = 1;
  }
}
