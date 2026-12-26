'use strict';
// --host: Claude Code (the default), OpenCode or both.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {spawnSync} = require('child_process');
const {main, createEnv, findOpencodePackage, REPO_ROOT} = require('../../install/install.js');
const {fakeEnv} = require('./fake-env.js');

const ADD = 'opencode plugin add @bandii/bobbin@0.1.2';
const INIT = 'openspec init --tools opencode --scope global --no-animation --no-copilot-cloud';
const bare = () => ({
  tools: {git: 'g 2.0.0', npm: '10.0.0', claude: '2.1.0', openspec: null, opencode: '2.6.7'},
  skills: false,
  plugins: [],
  marketplaces: [],
  opencodeSkills: false,
  opencodePlugins: [],
});
const commands = (f) => f.calls.map((c) => c.argv[0]);
const readJson = (...parts) => JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ...parts), 'utf8'));

test('@add-opencode-support the default host is Claude Code and OpenCode is left alone', async () => {
  const run = async (argv) => {
    const f = fakeEnv(bare());
    f.env.readOpencodeVersions = () => assert.fail('OpenCode versions are not read for Claude Code');
    assert.equal(await main(argv, f.env), 1);
    return f;
  };
  const plain = await run(['--check']);
  const explicit = await run(['--host', 'claude', '--check']);
  assert.equal(explicit.output(), plain.output());
  assert.ok(!commands(plain).includes('opencode'));
  assert.doesNotMatch(plain.output(), /OpenCode|Common/);
});

test('@add-opencode-support --host opencode --yes installs only the OpenCode target', async () => {
  const f = fakeEnv(bare());
  assert.equal(await main(['--host', 'opencode', '--yes'], f.env), 0);
  assert.deepEqual(f.prompts, []);
  assert.deepEqual(f.installCalls(), ['npm install -g @fission-ai/openspec@2.4.1', INIT, ADD]);
  assert.equal(f.calls.find((c) => c.argv[1] === 'init').cwd, f.tempDirs[0]);
  assert.ok(!commands(f).includes('claude'));
  assert.doesNotMatch(f.output(), /Claude|memsearch|Compound Engineering/);
  assert.match(f.output(), /^Bobbin package in OpenCode\s+ready, 0\.1\.2/m);
  assert.match(f.output(), /All required items are ready\./);

  const again = fakeEnv(f.state);
  assert.equal(await main(['--host', 'opencode', '--yes'], again.env), 0);
  assert.deepEqual(again.installCalls(), []);
});

test('@add-opencode-support --host both checks common items once and reports each target', async () => {
  const f = fakeEnv(bare());
  assert.equal(await main(['--host', 'both', '--yes'], f.env), 0);
  assert.deepEqual(f.installCalls(), [
    'npm install -g @fission-ai/openspec@2.4.1',
    'openspec init --tools claude --scope global --no-animation --no-copilot-cloud',
    'claude plugin marketplace add https://github.com/bandii/claude-marketplace.git',
    'claude plugin install bobbin@bandii',
    INIT,
    ADD,
  ]);
  assert.equal(f.calls.filter((c) => c.argv.join(' ') === 'git --version').length, 1);
  const table = f.output().split(/^-+ {2}-+$/m)[1];
  assert.match(table, /\[Common\][\s\S]*^Git[\s\S]*\[Claude Code target\][\s\S]*^Claude Code CLI[\s\S]*\[OpenCode target\][\s\S]*^OpenCode CLI/m);
});

test('@add-opencode-support --host both lists what is wrong under its own target', async () => {
  const f = fakeEnv({opencodePlugins: []});
  assert.equal(await main(['--host', 'both', '--check'], f.env), 1);
  const out = f.output();
  assert.match(out, /\[OpenCode target\]\n {2}x Bobbin package in OpenCode: MISSING\n {6}fix: opencode plugin add @bandii\/bobbin@0\.1\.2/);
  assert.match(out, /^Claude Code: ready to use\nOpenCode: NOT ready$/m);
});

test('@add-opencode-support --check installs nothing and exits as a declined run does', async () => {
  for (const host of ['opencode', 'both']) {
    const checked = fakeEnv(bare());
    const declined = fakeEnv(bare());
    assert.equal(await main(['--check', '--host', host], checked.env), 1);
    assert.equal(await main(['--host', host], declined.env), 1);
    assert.deepEqual(checked.installCalls(), []);
    assert.deepEqual(checked.prompts, []);
    assert.deepEqual(declined.installCalls(), []);
  }
});

test('@add-opencode-support an unknown or missing --host value changes nothing', async () => {
  for (const argv of [['--host', 'vscode'], ['--host'], ['--host', '--yes'], ['--host', 'vscode', '--host', 'claude']]) {
    const f = fakeEnv(bare());
    assert.equal(await main([...argv, '--yes'], f.env), 2, argv.join(' '));
    assert.deepEqual(f.calls, []);
    assert.match(f.output(), /--host claude, --host opencode or --host both/);
  }
});

test('@add-opencode-support a missing or old OpenCode stops with where to get it', async () => {
  for (const [opencode, word] of [[null, 'missing'], ['1.4.0', 'too old']]) {
    for (const host of ['opencode', 'both']) {
      const f = fakeEnv({...bare(), tools: {...bare().tools, opencode}});
      assert.equal(await main(['--host', host, '--yes'], f.env), 1);
      assert.deepEqual(f.installCalls(), []);
      assert.match(f.output(), new RegExp(`OpenCode is ${word}\\. Install OpenCode 2\\.6\\.7 or newer first \\(https://opencode\\.ai\\)`));
      assert.match(f.output(), /x OpenCode CLI: (MISSING|TOO OLD)/);
    }
  }
});

test('@add-opencode-support a newer OpenCode is reported and does not fail', async () => {
  const f = fakeEnv({tools: {git: 'g 2.0.0', npm: '10.0.0', openspec: '2.4.1', opencode: '2.7.0'}});
  assert.equal(await main(['--host', 'opencode', '--yes'], f.env), 0);
  assert.match(f.output(), /OpenCode CLI\s+NEWER, found 2\.7\.0, tested 2\.6\.7/);
  assert.deepEqual(f.installCalls(), []);
});

test('@add-opencode-support the approved package command is the only OpenCode change', async () => {
  const f = fakeEnv({opencodePlugins: [], answers: [true]});
  assert.equal(await main(['--host', 'opencode'], f.env), 0);
  assert.deepEqual(f.installCalls(), [ADD]);
  assert.equal(f.prompts.length, 1);
  assert.match(f.output(), new RegExp(`^ {2}${ADD.replace(/\./g, '\\.')}$`, 'm'));
  // The installer has no code that writes a file.
  const source = fs.readFileSync(path.join(REPO_ROOT, 'install', 'install.js'), 'utf8');
  assert.doesNotMatch(source, /writeFile|appendFile|createWriteStream|copyFile/);
});

test('@add-opencode-support a version that npm does not offer is reported with the clone steps', async () => {
  const f = fakeEnv({opencodePlugins: [], npmOffers: ['0.1.1']});
  assert.equal(await main(['--host', 'opencode', '--yes'], f.env), 1);
  assert.deepEqual(f.installCalls(), [ADD]);
  const summary = f.output().split('!!! MISSING OR WRONG')[1];
  assert.match(summary, /x Bobbin package in OpenCode: MISSING/);
  assert.match(summary, /\| npm error 404 No match found for version 0\.1\.2/);
  assert.match(summary, /"OpenCode from a clone" in .*quick-start\.md/);
  assert.match(fs.readFileSync(path.join(REPO_ROOT, 'docs', 'quick-start.md'), 'utf8'), /^### OpenCode from a clone\r?$/m);
});

test('@add-opencode-support the listed package is read with its version and state', async () => {
  const name = '@bandii/bobbin';
  assert.equal(findOpencodePackage('@bandii/bobbin-extra@1.0.0\n@other/bobbin\n', name), null);
  assert.equal(findOpencodePackage('  @bandii/bobbin  v0.1.1  enabled\n', name).version, '0.1.1');
  assert.equal(findOpencodePackage('\x1b[32m@bandii/bobbin@0.1.2\x1b[0m', name).version, '0.1.2');
  for (const [line, pattern, code] of [
    ['@bandii/bobbin@0.1.1', /OTHER VERSION, found 0\.1\.1, tested 0\.1\.2/, 0],
    ['@bandii/bobbin@0.2.0', /NEWER, found 0\.2\.0/, 0],
    ['@bandii/bobbin@0.1.2 (disabled)', /DISABLED[\s\S]*enable the package in your OpenCode configuration/, 1],
    ['@bandii/bobbin@0.1.2 failed to load', /NOT LOADED/, 1],
  ]) {
    const f = fakeEnv({opencodePlugins: [line]});
    assert.equal(await main(['--host', 'opencode', '--check'], f.env), code, line);
    assert.match(f.output(), pattern, line);
  }
});

test('@add-opencode-support the OpenCode versions come from export/opencode in this clone', async () => {
  const version = readJson('export', 'opencode', 'package.json').version;
  const tested = readJson('export', 'opencode', 'tested-versions.json').opencode;
  const f = fakeEnv({tools: {git: 'g 2.0.0', npm: '10.0.0', openspec: '2.4.1', opencode: '0.0.1'}, opencodePlugins: []});
  f.env.readOpencodeVersions = createEnv().readOpencodeVersions;
  await main(['--host', 'opencode', '--check'], f.env);
  assert.ok(f.output().includes(`tested >= ${tested}`), f.output());
  assert.ok(f.output().includes(`opencode plugin add @bandii/bobbin@${version}`), f.output());
});

// sh on PATH, or Git for Windows' sh next to git.exe.
function findSh() {
  if (spawnSync('sh', ['-c', 'exit 0']).status === 0) return 'sh';
  if (process.platform !== 'win32') return null;
  const where = spawnSync('where', ['git'], {encoding: 'utf8'});
  for (const git of (where.stdout || '').split(/\r?\n/).filter(Boolean)) {
    const sh = path.join(path.dirname(path.dirname(git)), 'bin', 'sh.exe');
    if (fs.existsSync(sh)) return sh;
  }
  return null;
}

const SH = findSh();
const BAD_HOSTS = [['--check', '--host', 'vscode'], ['--check', '--host']];

test('@add-opencode-support install.sh rejects a wrong --host before any install [any-os]', {skip: !SH && 'no sh found'}, () => {
  for (const args of BAD_HOSTS) {
    const r = spawnSync(SH, [path.join(REPO_ROOT, 'install', 'install.sh'), ...args], {encoding: 'utf8'});
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, /Invalid --host value/);
  }
});

test('@add-opencode-support install.ps1 rejects a wrong --host before any install [windows]', {skip: process.platform !== 'win32' && 'Windows only'}, () => {
  const script = path.join(REPO_ROOT, 'install', 'install.ps1');
  for (const args of BAD_HOSTS) {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, ...args], {encoding: 'utf8'});
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, /Invalid --host value/);
  }
});
