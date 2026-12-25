'use strict';
// The archive gate of OpenCode, in the session hook "prompt". OpenCode cannot reject a prompt there, so
// a blocked archive prompt is replaced with an ordinary instruction before the session admits it. The
// decision is the shared one of plugin/lib/archive.js. Behavior: the requirement "Archive prompts
// cannot bypass the gate". The same hook gives a Bobbin command that arrives as plain text its prompt.
const {parseArchivePrompt, decideArchive, activeChanges} = require('../generated/lib/archive.js');
const {expandTyped} = require('./registry.js');

const HOOK = 'prompt';
const ARCHIVE_SKILL = 'openspec-archive-change';
// A command file reaches the hook as its expanded text, without the typed command. These are the first
// line of OpenSpec's archive command and the line that holds its arguments.
const COMMAND_START = /^Archive a completed change in the experimental workflow\./;
const COMMAND_ARGUMENTS = /^\*\*Provided arguments\*\*:[ \t]*(.*)$/m;

const isArchiveSkill = (skill) => skill?.id === ARCHIVE_SKILL;

// The change an attached archive skill would get: the one active change that the text names. With none
// or several, the shared decision looks at all active changes.
function namedChange(text, directory) {
  const words = new Set(text.split(/[\s"'`,;:()]+/).map((word) => word.replace(/\.+$/, '')));
  const named = activeChanges(directory).filter((change) => words.has(change));
  return named.length === 1 ? named[0] : '';
}

// Null for a prompt that is not an archive. Otherwise a function of the session directory that gives
// the prompt for the shared decision, and the name the user knows the command by.
function recognize(prompt) {
  const text = typeof prompt?.text === 'string' ? prompt.text.trim() : '';
  // OpenCode also names a command file in a subfolder "opsx/archive".
  const shared = text.replace(/^\/opsx\/archive(?=\s|$)/, '/opsx:archive');
  const parsed = parseArchivePrompt(shared);
  if (parsed) {
    return {prompt: () => shared, typed: shared === text ? parsed.command : '/opsx/archive'};
  }
  if (COMMAND_START.test(text)) {
    const args = COMMAND_ARGUMENTS.exec(text)?.[1] ?? '';
    return {prompt: () => `/opsx-archive ${args}`, typed: '/opsx-archive'};
  }
  if (prompt?.skills?.some(isArchiveSkill)) {
    return {prompt: (directory) => `/${ARCHIVE_SKILL} ${namedChange(text, directory)}`, typed: `/${ARCHIVE_SKILL}`};
  }
  return null;
}

// The reason to block, or null. An error blocks too.
async function blockReason(ctx, sessionID, archive) {
  try {
    const {directory} = (await ctx.session.get({sessionID})).location;
    // Without a directory, the shared code would check the folder of the OpenCode process.
    if (!directory) throw new Error('the session has no directory');
    const prompt = archive.prompt(directory);
    const verdict = decideArchive(prompt, directory);
    if (!verdict.block) return null;
    const {command} = parseArchivePrompt(prompt);
    return verdict.reason.replace(`${command} <change>`, () => `${archive.typed} <change>`);
  } catch (err) {
    return `archive-gate could not check the change and blocks the archive: ${err?.message ?? err}`;
  }
}

const replacement = (reason) => [
  'Bobbin\'s archive-gate blocked an OpenSpec archive request. Do not archive any change: do not load the',
  'archive skill, do not run "openspec archive" and do not move a change folder. Show the user the reasons',
  'below and stop.',
  '',
  reason,
].join('\n');

// A mention points at a place in the old text.
const unmentioned = ({mention, ...attachment}) => attachment;

function replaceText(prompt, text) {
  prompt.text = text;
  for (const kind of ['skills', 'files', 'agents']) {
    if (prompt[kind]) prompt[kind] = prompt[kind].map(unmentioned);
  }
}

// OpenCode reads the event back after the hook, so the changes go into the event itself.
async function onPrompt(ctx, event) {
  const expanded = expandTyped(event.prompt?.text);
  if (expanded !== null) {
    replaceText(event.prompt, expanded);
    return;
  }
  const archive = recognize(event.prompt);
  if (!archive) return;
  const reason = await blockReason(ctx, event.sessionID, archive);
  if (!reason) return;

  const {prompt} = event;
  if (prompt.skills) prompt.skills = prompt.skills.filter((skill) => !isArchiveSkill(skill));
  replaceText(prompt, replacement(reason));
  event.metadata = {...event.metadata, bobbin: {gate: 'archive-gate', blocked: true}};
}

// The gate reads the folder of the session. On a host without that call the hook stays unregistered.
async function registerPromptGate(ctx) {
  const {hook, get} = ctx.session ?? {};
  if (![hook, get].every((api) => typeof api === 'function')) return;
  await ctx.session.hook(HOOK, (event) => onPrompt(ctx, event));
}

module.exports = {registerPromptGate};
