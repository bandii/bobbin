'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {main, REPO_ROOT} = require('../../install/install.js');
const {fakeEnv} = require('./fake-env.js');

test('plugin missing: summary shows both claude plugin commands, exit non-zero', async () => {
  const f = fakeEnv({plugins: [], marketplaces: []});
  assert.equal(await main(['--check'], f.env), 1);
  const out = f.output();
  assert.match(out, /!!! MISSING OR WRONG - Bobbin is NOT ready !!!/);
  assert.match(out, /x Bobbin plugin in Claude Code: MISSING/);
  assert.ok(out.includes(`fix: claude plugin marketplace add ${REPO_ROOT.includes(' ') ? `"${REPO_ROOT}"` : REPO_ROOT}`), out);
  assert.match(out, /then: claude plugin install bobbin@bobbin/);
});

test('missing Claude Code: link shown, nothing installed, exit non-zero', async () => {
  const f = fakeEnv({tools: {git: 'g 2.0.0', npm: '10.0.0', claude: null, openspec: null}, plugins: []});
  assert.equal(await main(['--yes'], f.env), 1);
  assert.deepEqual(f.installCalls(), []);
  assert.match(f.output(), /Claude Code is missing\. Install it first \(https:\/\/code\.claude\.com\/docs\/en\/setup\)/);
  assert.match(f.output(), /x Claude Code CLI: MISSING[\s\S]*fix: install Claude Code first/);
});

test('absent optional companion is shown as optional and does not change the exit code', async () => {
  const f = fakeEnv();
  const companions = [{id: 'helper@somewhere', label: 'Helper plugin', why: 'optional: adds nicer diffs'}];
  assert.equal(await main([], f.env, {companions}), 0);
  const out = f.output();
  assert.match(out, /^Helper plugin\s+optional, absent/m);
  assert.match(out, /Optional \(not required, not installed by this script\):\n {2}- Helper plugin: optional, absent\. optional: adds nicer diffs/);
  assert.match(out, /All required items are ready\./);
  assert.deepEqual(f.installCalls(), []);
});

test('@ce-companion Compound Engineering is an optional companion and is never installed', async () => {
  const f = fakeEnv();
  assert.equal(await main(['--yes'], f.env), 0);
  const out = f.output();
  assert.match(out, /^Compound Engineering plugin\s+optional, absent/m);
  assert.match(out, /claude plugin marketplace add EveryInc\/compound-engineering-plugin/);
  assert.match(out, /claude plugin install compound-engineering@compound-engineering-plugin/);
  assert.ok(!f.installCalls().some((c) => c.join(' ').includes('compound-engineering')), JSON.stringify(f.installCalls()));
});

test('@ce-companion Compound Engineering shows ready when installed and enabled', async () => {
  const f = fakeEnv({
    plugins: [
      {id: 'bobbin@bobbin', version: '0.1.0', enabled: true},
      {id: 'compound-engineering@compound-engineering-plugin', version: '3.32.2', enabled: true},
    ],
  });
  assert.equal(await main(['--yes'], f.env), 0);
  assert.match(f.output(), /^Compound Engineering plugin\s+ready/m);
});

test('memsearch is the default optional companion and is never installed', async () => {
  const f = fakeEnv();
  assert.equal(await main(['--yes'], f.env), 0);
  const out = f.output();
  assert.match(out, /^memsearch plugin\s+optional, absent/m);
  assert.match(out, /claude plugin install memsearch@memsearch-plugins/);
  assert.ok(!f.installCalls().some((c) => c.join(' ').includes('memsearch')), JSON.stringify(f.installCalls()));
});
