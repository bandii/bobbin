'use strict';
// The conductor skill and /bobbin:run command: structure only, the behavior is checked by the epic-execution headless story.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..', 'plugin');
const SKILL = path.join(ROOT, 'skills', 'conductor', 'SKILL.md');
const RUN = path.join(ROOT, 'commands', 'run.md');

function split(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text);
  assert.ok(m, 'frontmatter block');
  const front = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
    if (kv) front[kv[1]] = kv[2];
  }
  return {front, body: m[2]};
}

const skill = () => split(fs.readFileSync(SKILL, 'utf8'));

test('@epic-execution frontmatter has name conductor and a real description', () => {
  const {front} = skill();
  assert.equal(front.name, 'conductor');
  assert.ok(front.description.length > 20);
  assert.ok(!/placeholder|not implemented/i.test(front.description));
});

test('@epic-execution @epic-land body names every epic.js subcommand and both tier.js forms', () => {
  const {body} = skill();
  for (const sub of ['start', 'ready', 'prepare', 'discard', 'commit-plan']) {
    assert.ok(body.includes(`\`${sub} `), `epic.js ${sub}`);
  }
  assert.ok(body.includes('${CLAUDE_PLUGIN_ROOT}/scripts/epic.js'));
  assert.ok(body.includes('scripts/tier.js" land'));
  assert.ok(body.includes('scripts/tier.js" full'));
  assert.doesNotMatch(body, /`(integrate|merge) </);
  assert.doesNotMatch(body, /epic\.js"? (integrate|merge)\b/);
  assert.doesNotMatch(body, /tier\.js"? component\b/);
});

test('@epic-execution body names the worker agent and background runs', () => {
  const {body} = skill();
  assert.ok(body.includes('bobbin:bobbin-worker'));
  assert.ok(body.includes('run_in_background'));
  assert.ok(body.includes('7200000'));
  assert.ok(body.includes('AskUserQuestion'));
});

test('@commit-messages body still contains no git write command', () => {
  const {body} = skill();
  assert.ok(!/git\s+(commit|rebase|merge|worktree|push|checkout|branch)/.test(body));
});

test('@lessons-learned body names the lessons subcommand, --park, --clear and parkedLessons', () => {
  const {body} = skill();
  assert.match(body, /epic\.js" lessons|`lessons <change>/);
  for (const w of ['--park', '--clear', 'parkedLessons']) assert.ok(body.includes(w), w);
});

test('@epic-execution run.md keeps its argument hint, names the skill and is no placeholder', () => {
  const {front, body} = split(fs.readFileSync(RUN, 'utf8'));
  assert.equal(front['argument-hint'], '<change> [sequential | <max workers>]');
  assert.ok(front.description);
  assert.ok(body.includes('conductor'));
  assert.ok(body.includes('$ARGUMENTS'));
  assert.ok(!/placeholder|not implemented/i.test(body));
});
