'use strict';
// Reads the JSON a Claude Code hook receives on stdin. Unknown fields are kept and ignored.

const fs = require('fs');
const { normalizePath } = require('./paths.js');

const WORKER_AGENT_TYPE = 'bobbin:bobbin-worker';
const PATH_FIELDS = ['cwd', 'transcript_path', 'agent_transcript_path'];

function parseHookInput(text) {
  if (!text || !text.trim()) return {};
  const data = JSON.parse(text);
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return {};
  for (const key of PATH_FIELDS) {
    if (typeof data[key] === 'string') data[key] = normalizePath(data[key]);
  }
  return data;
}

function readHookInput(fd = 0) {
  let text = '';
  try {
    text = fs.readFileSync(fd, 'utf8');
  } catch (err) {
    // No stdin attached (EOF/EAGAIN on some platforms) counts as empty input.
    if (!['EAGAIN', 'EOF', 'ENXIO'].includes(err.code)) throw err;
  }
  return parseHookInput(text);
}

function isWorker(input) {
  return Boolean(input) && input.agent_type === WORKER_AGENT_TYPE;
}

module.exports = { WORKER_AGENT_TYPE, parseHookInput, readHookInput, isWorker };
