'use strict';
// Compaction of OpenCode: the session hook "experimental.idle" asks for it at a pause point of
// /bobbin:go, and the hook "compaction" tells the summary what to keep. The feature is optional: it
// never stops a run, and no step needs it. Behavior: openspec/specs/session-compaction/spec.md.
const {KEEP, isPauseLine} = require('../generated/lib/pause.js');
const {isWorker} = require('../generated/lib/input.js');

// What a session that used Bobbin says somewhere: a command, or the conductor skill.
const BOBBIN = /\/bobbin:(?:go|run)\b|bobbin:conductor/;

// A worker, or any other session that another one started.
async function isMainSession(ctx, sessionID) {
  const session = await ctx.session.get({sessionID});
  return !session.parentID && !isWorker({agent_type: session.agent});
}

const textParts = (message) => (message.content ?? []).filter((part) => part.type === 'text').map((part) => part.text);

// Where a message can show Bobbin. Other tool input and output stays out: a session that only read a
// file about Bobbin did not use it. After an earlier compaction, only the summary still names it.
function traces(message) {
  const loaded = (message.content ?? [])
    .filter((part) => part.type === 'tool' && part.name === 'skill')
    .map((part) => part.state?.input?.id);
  const skill = message.type === 'skill' ? [message.skill, message.name] : [];
  return [message.text, message.summary, ...textParts(message), ...skill, ...loaded];
}

const usedBobbin = (messages) => messages.some((message) => traces(message)
  .some((text) => typeof text === 'string' && BOBBIN.test(text)));

// `handled` holds the IDs of the messages that already had their compaction. After a failed one the
// idle hook runs again for the same message, so without it the request would repeat for ever.
async function onIdle(ctx, handled, {sessionID, background}) {
  if (background?.length) return;
  try {
    if (!await isMainSession(ctx, sessionID)) return;
    const messages = await ctx.session.context({sessionID});
    const last = messages.findLast((message) => message.type === 'assistant');
    if (!last || handled.has(last.id) || !isPauseLine(textParts(last).join('\n'))) return;
    handled.add(last.id);
    await ctx.session.compact({sessionID});
  } catch {
    // The session stays as it was, and the pause line still names the command to continue with.
  }
}

async function onCompaction(ctx, event) {
  try {
    const {sessionID, system} = event;
    if (system.some((part) => (part?.text ?? part) === KEEP)) return;
    if (!await isMainSession(ctx, sessionID)) return;
    if (!usedBobbin(await ctx.session.context({sessionID}))) return;
    // In the form of the parts that are there.
    system.push(typeof system[0] === 'string' ? KEEP : {type: 'text', text: KEEP});
  } catch {
    // The compaction goes on without the list.
  }
}

// Takes the context of the host itself, not the watched one of the host check: this idle hook is not
// the verify gate. On a host without compaction nothing stays registered.
async function registerCompaction(ctx) {
  const {hook, get, context, compact} = ctx.session ?? {};
  if (![hook, get, context, compact].every((api) => typeof api === 'function')) return;
  const handled = new Set();
  let summary;
  try {
    summary = await ctx.session.hook('compaction', (event) => onCompaction(ctx, event));
    await ctx.session.hook('experimental.idle', (event) => onIdle(ctx, handled, event));
  } catch {
    await summary?.dispose?.();
  }
}

module.exports = {registerCompaction};
