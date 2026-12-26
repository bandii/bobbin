'use strict';
// The line that the verify gate puts into every counted block, so that a report can count the blocks
// wherever the host stores the message. It holds no quote and no backslash, so JSON escaping does
// not change it.

// The agent ID with only the characters that are also safe in a file name.
function safeId(agentId) {
  return String(agentId || 'unknown').replace(/[^A-Za-z0-9._-]/g, '_');
}

function marker(agentId, failure) {
  return `[bobbin-gate-block agent=${safeId(agentId)} failure=${failure}]`;
}

// The number of different failures of `agentId` with a marker anywhere in `records`.
function countMarkers(records, agentId) {
  const id = safeId(agentId).replace(/\./g, '\\.');
  const re = new RegExp(`\\[bobbin-gate-block agent=${id} failure=(\\d+)\\]`, 'g');
  const failures = new Set();
  for (const record of records) {
    for (const m of String(JSON.stringify(record)).matchAll(re)) failures.add(Number(m[1]));
  }
  return failures.size;
}

module.exports = {safeId, marker, countMarkers};
