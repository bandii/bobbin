// Compacts the session after the pause line of /bobbin:go, and tells every compaction of a
// Bobbin session what to keep. A hooks module of Claude Code: it has no Node, so it holds its
// own copy of the pattern, the cleanup and the list of plugin/lib/pause.js. A test checks that
// the copies agree. Behavior: openspec/specs/session-compaction/spec.md.

const PAUSE_PATTERN = /^Safe to compact: (?:the plan is written|the epic is ready for review)\. Continue with \/bobbin:go \S+$/;

const KEEP = 'This session runs a Bobbin change. Keep: the change name; for each open story the attempts used and the failure notes; held stories and why; the worker limit; whether the epic is locked and why; the fix counter; the next command.';

const USED_IN_TEXT = /\/bobbin:(?:go|run)\b|bobbin:conductor/;
const USED_AS_SKILL = /^bobbin:(?:go|run|conductor)$/;

// The host refuses a command from inside a hook that the turn waits on.
const DELAY_MS = 300;

// A line without the Markdown marks around it (quote, heading, list, bold, italic, code).
function bare(line) {
  return line
    .replace(/[`*]/g, '')
    .trim()
    .replace(/^(?:(?:>|#+|[-+]|\d+\.)\s*)+/, '')
    .replace(/^[_~\s]+|[_~\s]+$/g, '');
}

function isPauseLine(text) {
  if (typeof text !== 'string') return false;
  const last = text.split('\n').map(bare).filter(Boolean).pop();
  return last !== undefined && PAUSE_PATTERN.test(last);
}

function usedBobbin(messages) {
  return (messages || []).some((m) => USED_IN_TEXT.test(m.text)
    || (m.toolUses || []).some((u) => u.tool === 'Skill' && USED_AS_SKILL.test(u.input?.skill)));
}

async function compact($) {
  try {
    await $.command.run({command: 'compact', args: KEEP});
  } catch {
    // A compaction is never needed: the session goes on with its conversation.
  }
}

export function register(on) {
  on('turn.complete', ($, e, next) => {
    if (e.agentId === undefined && isPauseLine(e.answer)) $.clock.after(DELAY_MS, () => compact($));
    return next(e);
  });

  on('session.compact', ($, e, next) => {
    if (e.agentId !== undefined || !usedBobbin(e.messages) || e.instructions?.includes(KEEP)) return next(e);
    return next({...e, instructions: e.instructions ? `${e.instructions}\n\n${KEEP}` : KEEP});
  });
}
