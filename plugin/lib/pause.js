'use strict';
// The pause line of /bobbin:go and the list of what a compaction keeps. Pure: no file or git
// access. plugin/hooks/compact.js cannot load this file and holds its own copy of the pattern
// and the list. Behavior: openspec/specs/session-compaction/spec.md.

const SAFE = 'Safe to compact';
// What is done at each pause point; no other step has a line.
const DONE = Object.freeze({
  commit: 'the plan is written',
  review: 'the epic is ready for review',
});

const PAUSE_PATTERN = new RegExp(`^${SAFE}: (?:${Object.values(DONE).join('|')})\\. Continue with /bobbin:go \\S+$`);

const KEEP = 'This session runs a Bobbin change. Keep: the change name; for each open story the attempts used and the failure notes; held stories and why; the worker limit; whether the epic is locked and why; the fix counter; the next command.';

// The last line of a pause point, or null for every other step. With `compact: false` the
// line only names the command to continue with.
function pauseLine(step, change, compact = true) {
  if (!Object.prototype.hasOwnProperty.call(DONE, step)) return null;
  const next = `Continue with /bobbin:go ${change}`;
  return compact === false ? next : `${SAFE}: ${DONE[step]}. ${next}`;
}

// A line without the Markdown marks around it (quote, heading, list, bold, italic, code).
function bare(line) {
  return line
    .replace(/[`*]/g, '')
    .trim()
    .replace(/^(?:(?:>|#+|[-+]|\d+\.)\s*)+/, '')
    .replace(/^[_~\s]+|[_~\s]+$/g, '');
}

// Whether the last line with text says that it is safe to compact. Empty lines and lines of
// Markdown marks only (the end of a code block, a rule) do not count as text.
function isPauseLine(text) {
  if (typeof text !== 'string') return false;
  const last = text.split('\n').map(bare).filter(Boolean).pop();
  return last !== undefined && PAUSE_PATTERN.test(last);
}

module.exports = {KEEP, PAUSE_PATTERN, pauseLine, isPauseLine};
