'use strict';
// plugin/hooks/compact.js, registered with a fake `on` and called with a fake `$`.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const {pathToFileURL} = require('url');

const PLUGIN = path.join(__dirname, '..', '..', 'plugin');
const {KEEP, pauseLine, isPauseLine} = require(path.join(PLUGIN, 'lib', 'pause.js'));

const LINE = pauseLine('commit', 'add-upload');

async function load() {
  const {register} = await import(pathToFileURL(path.join(PLUGIN, 'hooks', 'compact.js')).href);
  const hooks = {};
  register((event, hook) => {
    hooks[event] = hook;
  });
  return hooks;
}

// `run` is what the host does with a command; `waits` collects the timers.
function fakeHost(run = async () => ({})) {
  const host = {waits: [], commands: []};
  host.$ = {
    clock: {
      after: (ms, fn) => {
        host.waits.push({ms, fn});
      }
    },
    command: {
      run: (input) => {
        host.commands.push(input);
        return run(input);
      }
    },
  };
  return host;
}

// One turn's end. Returns the host after its timers ran, and what `next` got.
async function turnEnd(fields, run) {
  const hooks = await load();
  const host = fakeHost(run);
  const e = {reason: 'answer', ...fields};
  const passed = [];
  const result = await hooks['turn.complete'](host.$, e, async (x) => {
    passed.push(x);
    return {text: x.answer};
  });
  assert.deepEqual(passed, [e]);
  assert.deepEqual(result, {text: e.answer});
  assert.deepEqual(host.commands, [], 'no command from inside the hook');
  for (const wait of host.waits) await wait.fn();
  return host;
}

// What the summarizer is told, after one `session.compact`.
async function compaction(fields) {
  const hooks = await load();
  let passed;
  await hooks['session.compact']({}, {trigger: 'auto', messages: [], ...fields}, async (x) => {
    passed = x;
    return {messages: []};
  });
  return passed;
}

const said = (text, toolUses = []) => [{role: 'user', text, toolUses}];
const BOBBIN = said('<command-name>/bobbin:go</command-name>');

test('@compact-between-steps a pause line starts one compaction', async () => {
  for (const step of ['commit', 'review']) {
    const host = await turnEnd({answer: `The work is done.\n\n${pauseLine(step, 'add-upload')}\n`});
    assert.deepEqual(host.waits.map((w) => w.ms), [300]);
    assert.deepEqual(host.commands, [{command: 'compact', args: KEEP}]);
  }
});

test('@compact-between-steps a worker or another last line starts none', async () => {
  const none = [
    {answer: LINE, agentId: 'a1'},
    {answer: ''},
    {answer: 'Two workers run in the background.'},
    {answer: `The line is:\n${LINE}\nTell me when to go on.`},
    {answer: pauseLine('commit', 'add-upload', false)},
  ];
  for (const fields of none) {
    const host = await turnEnd(fields);
    assert.deepEqual(host.waits, [], fields.answer);
    assert.deepEqual(host.commands, [], fields.answer);
  }
});

test('@compact-between-steps a refused compaction does not throw', async () => {
  const refusals = [
    async () => {
      throw new Error('usage limit');
    },
    () => {
      throw new Error('unknown command');
    },
  ];
  for (const refuse of refusals) {
    const host = await turnEnd({answer: LINE}, refuse);
    assert.equal(host.commands.length, 1);
  }
});

test("@compact-between-steps the instructions keep the user's text", async () => {
  const e = await compaction({trigger: 'manual', messages: BOBBIN, instructions: 'keep the API decision'});
  assert.equal(e.instructions, `keep the API decision\n\n${KEEP}`);
  assert.equal(e.trigger, 'manual');
  assert.equal(e.messages, BOBBIN);
});

test('@compact-between-steps the list is added once', async () => {
  assert.equal((await compaction({messages: BOBBIN})).instructions, KEEP);
  assert.equal((await compaction({messages: BOBBIN, instructions: KEEP})).instructions, KEEP);
  const both = `keep the API decision\n\n${KEEP}`;
  assert.equal((await compaction({messages: BOBBIN, instructions: both})).instructions, both);
});

test('@compact-between-steps a session without Bobbin is not changed', async () => {
  const other = [
    said('Fix the bobbin of the sewing machine.'),
    said('', [{tool: 'Skill', input: {skill: 'openspec'}}]),
    [],
  ];
  for (const messages of other) {
    assert.equal((await compaction({messages, instructions: 'short'})).instructions, 'short');
    assert.equal((await compaction({messages})).instructions, undefined);
  }
  assert.equal((await compaction({messages: BOBBIN, agentId: 'a1'})).instructions, undefined);

  const used = [
    said('/bobbin:run add-upload'),
    said('Base directory of the skill bobbin:conductor'),
    said('', [{tool: 'Skill', input: {skill: 'bobbin:conductor'}}]),
  ];
  for (const messages of used) assert.equal((await compaction({messages})).instructions, KEEP);
});

test('@compact-between-steps the module agrees with lib/pause.js', async () => {
  const lines = [
    LINE,
    pauseLine('review', 'add-upload'),
    `Done.\n\n\`${LINE}\``,
    `> **${LINE}**`,
    `- _${LINE}_`,
    `## ${LINE}`,
    `\`\`\`text\n${LINE}\n\`\`\``,
    `${LINE}\r\n\r\n---\r\n`,
    'Safe to compact: the plan is written. Continue with `/bobbin:go add-upload`',
    '',
    pauseLine('commit', 'add-upload', false),
    `${LINE} now`,
    `It says: ${LINE}`,
    `${LINE}\nAnything else?`,
    'Safe to compact: the run is done. Continue with /bobbin:go add-upload',
    'Safe to compact: the plan is written. Continue with /bobbin:go ',
  ];
  const answers = new Set();
  for (const answer of lines) {
    const host = await turnEnd({answer});
    assert.equal(host.commands.length, isPauseLine(answer) ? 1 : 0, JSON.stringify(answer));
    answers.add(isPauseLine(answer));
    for (const command of host.commands) assert.equal(command.args, KEEP);
  }
  assert.equal(answers.size, 2);
  assert.equal((await compaction({messages: BOBBIN})).instructions, KEEP);
});
