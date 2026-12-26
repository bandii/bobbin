'use strict';
// The verify gate of OpenCode, in the session hook "experimental.idle". Input that the hook admits
// runs in the same execution, so a blocked worker continues before its parent gets a result. The
// decision is the shared one of plugin/lib/gate.js. Behavior: the requirement "Verification before a
// worker goes idle".
const {decide, parseResult, readCounter, writeCounter, loadGateConfig} = require('../generated/lib/gate.js');
const {marker} = require('../generated/lib/gate-marker.js');
const {mainCheckout} = require('../generated/lib/git.js');
const {isWorker, WORKER_AGENT_TYPE} = require('../generated/lib/input.js');
const {DEFAULTS} = require('../generated/lib/validate-config.js');

const HOOK = 'experimental.idle';

// The text of the last assistant message of the session.
function finalMessage(messages) {
  const last = messages.findLast((message) => message.type === 'assistant');
  return (last?.content ?? []).filter((part) => part.type === 'text').map((part) => part.text).join('\n');
}

// The reason to send when the gate itself failed, or null when the worker may go idle. An error
// counts against the budget of the gate, so a lasting one cannot resume the worker for ever. It
// throws when it cannot block and cannot tell the conductor either; the execution then fails.
function gateError(directory, sessionID, message, error) {
  const parsed = parseResult(message);
  // Such a result is never landed.
  if (parsed.result === 'blocked' || parsed.result === 'failed') return null;

  const main = mainCheckout(directory);
  const counter = readCounter(main, sessionID);
  if (counter.exhausted) {
    // The conductor finds a used-up budget by the story.
    if (counter.story) return null;
    throw error;
  }
  const config = loadGateConfig(main);
  const budget = (config.ok ? config.config : DEFAULTS).retries.max_failed_verifications;
  const failures = counter.failures + 1;
  const exhausted = failures >= budget;
  const reason = `verify-gate failed and blocks to be safe: ${error.message}`;
  writeCounter(main, sessionID, {failures, exhausted, story: parsed.story ?? counter.story, last: reason});
  const line = marker(sessionID, failures);
  return exhausted
    ? `${reason}\n${line}\nThe failed-verification budget (${budget}) is used up. Stop working and finish with RESULT: failed, naming this error in REASON.`
    : `${reason}\n${line}\nFinish again with the same result block.`;
}

async function onIdle(ctx, {sessionID, background}) {
  // The session is not finished while it has background work.
  if (background?.length) return;
  const session = await ctx.session.get({sessionID});
  if (!isWorker({agent_type: session.agent})) return;

  const {directory} = session.location;
  let message = '';
  let reason;
  try {
    message = finalMessage(await ctx.session.context({sessionID}));
    const verdict = await decide({
      agent_type: WORKER_AGENT_TYPE,
      agent_id: sessionID,
      cwd: directory,
      last_assistant_message: message,
    });
    reason = verdict.allow ? null : verdict.reason;
  } catch (err) {
    reason = gateError(directory, sessionID, message, err);
  }
  if (reason) await ctx.session.prompt({sessionID, text: reason});
}

// The gate reads and resumes the worker through the session API. On a host without all of it the hook
// stays unregistered, and the host check refuses the run.
async function registerIdleGate(ctx) {
  const {hook, get, context, prompt} = ctx.session ?? {};
  if (![hook, get, context, prompt].every((api) => typeof api === 'function')) return;
  await ctx.session.hook(HOOK, (event) => onIdle(ctx, event));
}

module.exports = {registerIdleGate};
