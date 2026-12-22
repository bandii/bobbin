'use strict';
// Where Claude Code keeps the user's own files: $CLAUDE_CONFIG_DIR when it is set, else ~/.claude.
// One place, so the setup checks and the transcript reader cannot drift apart.

const os = require('os');
const path = require('path');

// `home` is the user's home folder (default: the real one); `env` the environment to read.
function claudeDir({env = process.env, home} = {}) {
  const custom = env && env.CLAUDE_CONFIG_DIR;
  return custom ? custom : path.join(home || os.homedir(), '.claude');
}

module.exports = {claudeDir};
