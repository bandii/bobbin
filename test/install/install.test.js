'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {main} = require('../../install/install.js');
const {fakeEnv} = require('./fake-env.js');

test('approved openspec install runs the exact command and re-checks', async () => {
  const f = fakeEnv({
    tools: {git: 'git version 2.45.1', npm: '10.9.0', claude: '2.1.329', openspec: null},
    answers: [true]
  });
  assert.equal(await main([], f.env), 0);
  assert.deepEqual(f.installCalls(), ['npm install -g @fission-ai/openspec@2.4.1']);
  assert.equal(f.prompts.length, 1);
  assert.match(f.output(), /^ {2}npm install -g @fission-ai\/openspec@2\.4\.1$/m);
  const openspecChecks = f.calls.filter((c) => c.argv.join(' ') === 'openspec --version');
  assert.equal(openspecChecks.length, 2);
  assert.match(f.output(), /All required items are ready\./);
});

test('declined install changes nothing and exits non-zero', async () => {
  const f = fakeEnv({tools: {git: 'g 2.0.0', npm: '10.0.0', claude: '2.1.0', openspec: null}, answers: [false]});
  assert.equal(await main([], f.env), 1);
  assert.deepEqual(f.installCalls(), []);
  assert.match(f.output(), /x OpenSpec CLI: MISSING/);
});

test('--yes installs without asking: openspec, skills in a temp dir, plugin', async () => {
  const f = fakeEnv({
    tools: {git: 'g 2.0.0', npm: '10.0.0', claude: '2.1.0', openspec: null},
    skills: false, plugins: [], marketplaces: [],
  });
  assert.equal(await main(['--yes'], f.env), 0);
  assert.deepEqual(f.prompts, []);
  assert.deepEqual(f.installCalls(), [
    'npm install -g @fission-ai/openspec@2.4.1',
    'openspec init --tools claude --scope global --no-animation --no-copilot-cloud',
    'claude plugin marketplace add https://github.com/bandii/claude-marketplace.git',
    'claude plugin install bobbin@bandii',
  ]);
  const init = f.calls.find((c) => c.argv[1] === 'init');
  assert.equal(init.cwd, f.tempDirs[0]);
});

test('--check runs no install command and gives the same exit code', async () => {
  const missing = () => fakeEnv({
    tools: {git: 'g 2.0.0', npm: '10.0.0', claude: '2.1.0', openspec: null},
    skills: false,
    plugins: [],
    answers: [false, false, false]
  });
  const checked = missing();
  const declined = missing();
  const codeCheck = await main(['--check'], checked.env);
  const codeDeclined = await main([], declined.env);
  assert.equal(codeCheck, 1);
  assert.equal(codeCheck, codeDeclined);
  assert.deepEqual(checked.installCalls(), []);
  assert.deepEqual(checked.prompts, []);
  assert.match(checked.output(), /check only, nothing is changed/);
});

test('a failing install shows the command and output, and the item stays missing', async () => {
  const f = fakeEnv({
    tools: {git: 'g 2.0.0', npm: '10.0.0', claude: '2.1.0', openspec: null},
    failCommands: ['npm install']
  });
  assert.equal(await main(['--yes'], f.env), 1);
  const out = f.output();
  assert.match(out, /> npm install -g @fission-ai\/openspec@2\.4\.1/);
  assert.match(out, /simulated failure of npm install/);
  assert.match(out, /x OpenSpec CLI: MISSING/);
  assert.match(out, /last attempt failed: npm install -g @fission-ai\/openspec@2\.4\.1 exited with code 1/);
  assert.doesNotMatch(out, /All required items are ready/);
});

test('a second run on a ready machine installs nothing', async () => {
  const f = fakeEnv({
    tools: {git: 'g 2.0.0', npm: '10.0.0', claude: '2.1.0', openspec: null},
    skills: false,
    plugins: [],
    marketplaces: []
  });
  assert.equal(await main(['--yes'], f.env), 0);
  const second = fakeEnv(f.state);
  assert.equal(await main(['--yes'], second.env), 0);
  assert.deepEqual(second.installCalls(), []);
  assert.match(second.output(), /All required items are ready\./);
});

test('existing marketplace is not added again; disabled plugin is enabled', async () => {
  const installed = fakeEnv({plugins: [], marketplaces: [{name: 'bandii'}]});
  assert.equal(await main(['--yes'], installed.env), 0);
  assert.deepEqual(installed.installCalls(), ['claude plugin install bobbin@bandii']);

  const disabled = fakeEnv({plugins: [{id: 'bobbin@bandii', version: '0.1.0', enabled: false}]});
  assert.match((await main(['--check'], disabled.env), disabled.output()), /DISABLED/);
  const enable = fakeEnv({plugins: [{id: 'bobbin@bandii', version: '0.1.0', enabled: false}]});
  assert.equal(await main(['--yes'], enable.env), 0);
  assert.deepEqual(enable.installCalls(), ['claude plugin enable bobbin@bandii']);
});

test('@installer-keeps-newer-openspec openspec at another version is reported and offered, but does not fail', async () => {
  const f = fakeEnv({tools: {git: 'g 2.0.0', npm: '10.0.0', claude: '2.1.0', openspec: '2.3.0'}});
  assert.equal(await main(['--check'], f.env), 0);
  assert.match(f.output(), /OpenSpec CLI\s+OTHER VERSION, found 2\.3\.0, tested 2\.4\.1/);
  assert.match(f.output(), /NOT AS TESTED/);
});

test('@installer-keeps-newer-openspec newer openspec is kept with --yes', async () => {
  const f = fakeEnv({tools: {git: 'g 2.0.0', npm: '10.0.0', claude: '2.1.0', openspec: '2.5.0'}});
  assert.equal(await main(['--yes'], f.env), 0);
  assert.ok(!f.installCalls().some((c) => c.startsWith('npm')));
  assert.match(f.output(), /OpenSpec CLI\s+NEWER, found 2\.5\.0, tested 2\.4\.1/);
  assert.match(f.output(), /left as it is/);
  assert.match(f.output(), /NOT AS TESTED/);
  assert.match(f.output(), /npm install -g @fission-ai\/openspec@2\.4\.1/);
});

test('@installer-keeps-newer-openspec newer openspec raises no prompt', async () => {
  const f = fakeEnv({tools: {git: 'g 2.0.0', npm: '10.0.0', claude: '2.1.0', openspec: '2.5.0'}});
  assert.equal(await main([], f.env), 0);
  assert.ok(!f.prompts.some((p) => /OpenSpec/.test(String(p))));
});

test('@installer-keeps-newer-openspec older openspec is still upgraded with --yes', async () => {
  const f = fakeEnv({tools: {git: 'g 2.0.0', npm: '10.0.0', claude: '2.1.0', openspec: '2.3.0'}});
  await main(['--yes'], f.env);
  assert.deepEqual(f.installCalls(), ['npm install -g @fission-ai/openspec@2.4.1']);
});

test('one OpenSpec skill alone is not enough for Claude Code', async () => {
  const f = fakeEnv({skills: ['openspec-propose']});
  assert.equal(await main(['--check'], f.env), 1);
  assert.match(f.output(), /x OpenSpec skills for Claude Code: MISSING/);
});

test('CLAUDE_CONFIG_DIR moves the folder of the OpenSpec skills', async () => {
  const f = fakeEnv({envVars: {CLAUDE_CONFIG_DIR: '/data/claude'}});
  assert.equal(await main(['--yes'], f.env), 0);
  assert.deepEqual(f.installCalls(), []);
});

test('Bobbin from a clone counts as installed and is enabled under its own id', async () => {
  const plugin = (enabled) => ({plugins: [{id: 'bobbin@bobbin', version: '0.1.0', enabled}], marketplaces: [{name: 'bobbin'}]});
  const ready = fakeEnv(plugin(true));
  assert.equal(await main(['--yes'], ready.env), 0);
  assert.deepEqual(ready.installCalls(), []);

  const disabled = fakeEnv(plugin(false));
  assert.equal(await main(['--yes'], disabled.env), 0);
  assert.deepEqual(disabled.installCalls(), ['claude plugin enable bobbin@bobbin']);
});
