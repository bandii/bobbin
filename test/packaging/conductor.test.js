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

test('@epic-land the script list names tier.js land and its exit code 3', () => {
  const {body} = skill();
  const m = /^## Scripts\r?\n([\s\S]*?)(?=^## )/m.exec(body);
  assert.ok(m, 'section exists');
  assert.ok(m[1].includes('scripts/tier.js" land <story-id> --change <change> --message <text>'));
  for (const f of ['stage', 'merged', 'integrate', 'component', 'merge', 'full']) {
    assert.ok(m[1].includes(`\`${f}\``), f);
  }
  assert.match(m[1], /Exit 0 means merged[^\n]*1 a reported problem[^\n]*2 an error[^\n]*3 merged but tier 3 not run/);
});

test('@epic-land step 4 calls land and handles exit 3 with tier.js full', () => {
  const {body} = skill();
  const step4 = /^4\. \*\*Worker returns\.\*\*[\s\S]*?(?=^5\. )/m.exec(body);
  assert.ok(step4);
  assert.match(step4[0], /`tier\.js land <id> --change <change> --message <message>` in the background and wait/);
  assert.match(step4[0], /commit-msg[^\n]*Do not count it[^\n]*call `land` again[^\n]*second rejection/);
  assert.match(step4[0], /\(exit 3\)[^\n]*Start `tier\.js full <change>` in the background and keep the epic busy/);
});

test('@epic-land no prepare or discard while a land call runs', () => {
  const {body} = skill();
  assert.match(body, /While a `land` call runs, run no `epic\.js` write command \(`prepare`, `discard`, `commit-plan`, `lessons --park`\) and start no worker/);
});

test('@epic-land resume and fix stories use land', () => {
  const {body} = skill();
  const step2 = /^2\. \*\*Resume\.\*\*[\s\S]*?(?=^3\. )/m.exec(body);
  const step6 = /^6\. \*\*Lock and fix stories\.\*\*[\s\S]*?(?=^7\. )/m.exec(body);
  assert.ok(step2 && step2[0].includes('`tier.js land`'));
  assert.ok(step6 && step6[0].includes('`tier.js land`'));
  assert.match(step6[0], /green landing unlocks the epic/);
  assert.match(step6[0], /Stage `full` is a failed fix attempt/);
});

test('step 1 does not offer planning for a config error, and step 2 lands leftovers after the full run', () => {
  const {body} = skill();
  const config = body.split(/\r?\n/).find((l) => l.includes('Exit 1 with `stage: config`')) || '';
  assert.match(config, /\/bobbin:setup/);
  assert.match(config, /and stop/);
  assert.doesNotMatch(config, /Offer/);
  const step2 = /^2\. \*\*Resume\.\*\*[\s\S]*?(?=^3\. )/m.exec(body);
  assert.match(step2[0], /only after the full run below has passed/);
});

test('@epic-execution body names the worker agent and background runs', () => {
  const {body} = skill();
  assert.ok(body.includes('bobbin:bobbin-worker'));
  assert.ok(body.includes('run_in_background'));
  assert.ok(body.includes('7200000'));
  assert.ok(body.includes('AskUserQuestion'));
});

test('@epic-execution body contains no git write command', () => {
  const {body} = skill();
  assert.ok(!/git\s+(commit|rebase|merge|worktree)/.test(body));
});

test('@commit-messages @epic-land body passes --message, names the fallback, AGENTS.md and commit-msg', () => {
  const {body} = skill();
  assert.ok(body.includes('--message'));
  assert.ok(body.includes('Conventional Commits'));
  assert.ok(body.includes('AGENTS.md'));
  assert.ok(body.includes('commit-msg'));
  assert.ok(/land <id> --change <change> --message/.test(body));
  assert.ok(/commit-plan <change> --message/.test(body));
});

test('@commit-messages body still contains no git write command', () => {
  const {body} = skill();
  assert.ok(!/git\s+(commit|rebase|merge|worktree|push|checkout|branch)/.test(body));
});

test('@epic-execution body names each failure-dialogue option', () => {
  const {body} = skill();
  for (const opt of ['Retry with a note', 'Edit or split', 'Fix the spec and re-plan', 'Skip', 'Stop']) {
    assert.ok(body.includes(opt), opt);
  }
});

test('@agent-notes body names conductorNotes and has the notes section with its rules', () => {
  const {body} = skill();
  assert.ok(body.includes('conductorNotes'));
  const m = /^## Notes from bobbin\.yaml\r?\n([\s\S]*?)(?=^## )/m.exec(body);
  assert.ok(m, 'section exists');
  assert.match(m[1], /never remove a check/);
  assert.match(m[1], /missing skill does not stop the run/);
  assert.match(m[1], /Show findings/);
  assert.match(m[1], /git write commands/);
});

test('@agent-notes step 1 points to the notes and step 9 mentions them', () => {
  const {body} = skill();
  const step1 = /^1\. \*\*Start\.\*\*[\s\S]*?(?=^2\. )/m.exec(body);
  assert.ok(step1 && step1[0].includes('conductorNotes'));
  const step9 = /^9\. \*\*Finish\.\*\*[\s\S]*$/m.exec(body);
  assert.ok(step9 && /notes/.test(step9[0]));
});

test('@lessons-learned body names the lessons subcommand, --park, --clear and parkedLessons', () => {
  const {body} = skill();
  assert.match(body, /epic\.js" lessons|`lessons <change>/);
  for (const w of ['--park', '--clear', 'parkedLessons']) assert.ok(body.includes(w), w);
});

test('@lessons-learned Lessons section has the memo, options, Bobbin issue and no-friction rule', () => {
  const {body} = skill();
  const m = /^## Lessons\r?\n([\s\S]*?)(?=^## )/m.exec(body);
  assert.ok(m, 'section exists');
  for (const w of ['openspec/lessons.md', '"Add"', '"Drop"', 'Bobbin issue']) assert.ok(m[1].includes(w), w);
  assert.match(m[1], /run without friction drafts nothing/);
  assert.match(m[1], /heredoc/);
  assert.match(m[1], /here-string/);
  assert.match(m[1], /like a commit `--message`/);
  assert.match(m[1], /do not edit `bobbin\.yaml`/i);
  assert.match(m[1], /do not commit/i);
});

test('@component-fixer step 6 names model.component for the first attempt and the attempts after it', () => {
  const {body} = skill();
  const step6 = /^6\. \*\*Lock and fix stories\.\*\*[\s\S]*?(?=^7\. )/m.exec(body);
  assert.ok(step6, 'step 6 exists');
  assert.match(step6[0], /`model\.component`/);
  assert.match(step6[0], /`model\.worker`/);
  assert.match(step6[0], /`retries\.worker` plus `retries\.escalator`/);
  assert.match(body, /`prepare`|prepare <story-id>/);
  assert.ok(!body.includes('(the fixer model) for every attempt'));
  assert.ok(!body.includes('all with the fixer model'));
});

test('@component-fixer the Lessons section says that a gate block alone is not friction', () => {
  const {body} = skill();
  const m = /^## Lessons\r?\n([\s\S]*?)(?=^## )/m.exec(body);
  assert.ok(m, 'section exists');
  assert.match(m[1], /verify-gate block that the worker fixes in the same attempt is not friction/);
});

test('@lessons-learned steps 1, 7 and 9 mention lessons', () => {
  const {body} = skill();
  const step1 = /^1\. \*\*Start\.\*\*[\s\S]*?(?=^2\. )/m.exec(body);
  const step7 = /^7\. \*\*Ask the human\.\*\*[\s\S]*?(?=^8\. )/m.exec(body);
  const step9 = /^9\. \*\*Finish\.\*\*[\s\S]*$/m.exec(body);
  for (const s of [step1, step7, step9]) assert.ok(s && /lessons/i.test(s[0]));
  assert.ok(/Headless:[^\n]*lessons/i.test(step7[0]));
});

test('@ownership-check-scope the conductor\'s lessons hint no longer says the memo stops the next run', () => {
  const {body} = skill();
  assert.ok(body.includes('stories cannot change `openspec/lessons.md` and setup warns about it'));
  assert.doesNotMatch(body, /would stop the next run/);
});

test('@full-run-queue body names exit 3, waiting and holder', () => {
  const {body} = skill();
  assert.match(body, /exit 3/);
  assert.ok(body.includes('`waiting`'));
  assert.ok(body.includes('`holder`'));
});

test('@full-run-queue a waiting run starts again and is no failed attempt', () => {
  const {body} = skill();
  const m = /\*\*A waiting full run[\s\S]*?(?=\n\n|$)/.exec(body);
  assert.ok(m, 'waiting paragraph');
  assert.match(m[0], /start `tier\.js full <change>` again in the background/);
  assert.match(m[0], /Count no attempt/);
  assert.match(m[0], /lock nothing/);
  assert.match(m[0], /start no fix story/);
  assert.match(m[0], /ask nothing/);
});

test('@full-run-queue steps 2, 4 and 6 mention the waiting case', () => {
  const {body} = skill();
  const step2 = /^2\. \*\*Resume\.\*\*[\s\S]*?(?=^3\. )/m.exec(body);
  const step4 = /^4\. \*\*Worker returns\.\*\*[\s\S]*?(?=^5\. )/m.exec(body);
  const step6 = /^6\. \*\*Lock and fix stories\.\*\*[\s\S]*?(?=^7\. )/m.exec(body);
  for (const s of [step2, step4, step6]) assert.ok(s && /waits|waiting/.test(s[0]) && /exit 3/.test(s[0]));
});

test('@epic-execution run.md keeps its argument hint, names the skill and is no placeholder', () => {
  const {front, body} = split(fs.readFileSync(RUN, 'utf8'));
  assert.equal(front['argument-hint'], '<change> [sequential | <max workers>]');
  assert.ok(front.description);
  assert.ok(body.includes('conductor'));
  assert.ok(body.includes('$ARGUMENTS'));
  assert.ok(!/placeholder|not implemented/i.test(body));
});
