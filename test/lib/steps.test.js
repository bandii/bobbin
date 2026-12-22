'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  selectComponents, resolveCmd, idSafe, changeOf, substitute, tailOf, runStep, runSteps,
} = require('../../plugin/lib/steps.js');

const NODE = process.execPath;
const nodeStep = (name, code, extra = {}) => ({name, cmd: [NODE, '-e', code], timeout_minutes: 1, ...extra});

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('@hooks.runner selectComponents picks the owners of the changed files in config order', () => {
  const config = {
    components: {
      core: {paths: ['src/**']},
      web: {paths: ['web/**']},
      repo: {paths: ['*', 'docs/**']},
    },
  };
  assert.deepEqual(selectComponents(config, ['src/a/b.js']), ['core']);
  assert.deepEqual(selectComponents(config, ['README.md', 'web/x.ts', 'src/y.js']), ['core', 'web', 'repo']);
  assert.deepEqual(selectComponents(config, []), []);
});

test('@hooks.runner resolveCmd uses the windows and macos overrides only on their platform', () => {
  const step = {name: 't', cmd: ['npm', 'test'], windows: ['npm.cmd', 'test'], macos: ['mac', 'test']};
  assert.deepEqual(resolveCmd(step, 'win32'), ['npm.cmd', 'test']);
  assert.deepEqual(resolveCmd(step, 'darwin'), ['mac', 'test']);
  assert.deepEqual(resolveCmd(step, 'linux'), ['npm', 'test']);
  assert.deepEqual(resolveCmd({cmd: ['a']}, 'win32'), ['a']);
});

test('@hooks.runner substitute fills {id} and {id_safe}', () => {
  assert.equal(idSafe('add-upload.parser'), 'add_upload_parser');
  assert.deepEqual(
    substitute(['-t', '@{id}', '-k', '{id_safe}', 'plain'], 'add-upload.parser'),
    ['-t', '@add-upload.parser', '-k', 'add_upload_parser', 'plain'],
  );
  assert.deepEqual(substitute(['{id}'], undefined), ['{id}']);
});

test('@epic-test-tags.guard substitute fills {change} and {change_safe} from the story ID', () => {
  assert.equal(changeOf('add-upload.parser'), 'add-upload');
  assert.equal(changeOf('fix-login'), 'fix-login');
  assert.deepEqual(
    substitute(['@{change}', '{change_safe}', '{id}', '{id_safe}'], 'add-upload.parser'),
    ['@add-upload', 'add_upload', 'add-upload.parser', 'add_upload_parser'],
  );
  assert.deepEqual(substitute(['@{change}', '{change_safe}'], 'fix-login'), ['@fix-login', 'fix_login']);
  assert.deepEqual(substitute(['{change}'], 'a.b.c'), ['a']);
  assert.deepEqual(substitute(['{change}', '{change_safe}'], undefined), ['{change}', '{change_safe}']);
});

test('@hooks.runner tailOf keeps the last 60 lines and at most 4 KB', () => {
  const many = Array.from({length: 100}, (_, i) => `line ${i}`).join('\n');
  const t = tailOf(many);
  assert.equal(t.split('\n').length, 60);
  assert.match(t, /line 99$/);
  assert.ok(Buffer.byteLength(tailOf('x'.repeat(10000))) <= 4096);
});

test('@hooks.runner a passing step is ok and a failing one returns its exit code and output tail', async () => {
  const ok = await runStep(nodeStep('pass', 'console.log("fine")'), {id: 'a.b'});
  assert.equal(ok.ok, true);
  assert.equal(ok.code, 0);
  const bad = await runStep(nodeStep('fail', 'console.error("broken here"); process.exit(3)'));
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 3);
  assert.equal(bad.name, 'fail');
  assert.match(bad.tail, /broken here/);
});

test('@hooks.runner placeholders reach the program and cwd is honored', async () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-steps-')));
  try {
    const r = await runStep(
      nodeStep('args', 'console.log(JSON.stringify([process.argv.slice(1), process.cwd()]))', {
        cmd: [NODE, '-e', 'console.log(JSON.stringify([process.argv.slice(1), process.cwd()]))', '@{id}', '{id_safe}'],
      }),
      {id: 'add-upload.parser', cwd: dir},
    );
    const [args, cwd] = JSON.parse(r.tail);
    assert.deepEqual(args, ['@add-upload.parser', 'add_upload_parser']);
    assert.equal(fs.realpathSync(cwd), dir);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('@hooks.runner a missing program fails with "command not found"', async () => {
  const r = await runStep({name: 'nope', cmd: ['bobbin-no-such-program-xyz', '--version']});
  assert.equal(r.ok, false);
  assert.match(r.tail, /command not found: bobbin-no-such-program-xyz/);
});

test('@hooks.runner runSteps stops at the first failure', async () => {
  const r = await runSteps([nodeStep('one', ''), nodeStep('two', 'process.exit(1)'), nodeStep('three', '')]);
  assert.equal(r.ok, false);
  assert.equal(r.failed.name, 'two');
  assert.equal(r.results.length, 2);
});

test('@hooks.runner a timed-out step is stopped together with its child processes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-steps-'));
  const pidFile = path.join(dir, 'grandchild.pid');
  try {
    const parent = `
      const { spawn } = require('child_process');
      const c = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 120000)'], { stdio: 'ignore' });
      require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(c.pid));
      setTimeout(() => {}, 120000);`;
    const started = Date.now();
    const r = await runStep({name: 'slow', cmd: [NODE, '-e', parent], timeout_minutes: 0.05});
    assert.equal(r.ok, false);
    assert.equal(r.timedOut, true);
    assert.match(r.tail, /timed out/);
    assert.ok(Date.now() - started < 30000);
    const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    for (let i = 0; i < 50 && alive(pid); i++) await sleep(100);
    assert.equal(alive(pid), false, 'grandchild still running');
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('@hooks.runner a .cmd step on Windows receives its arguments intact', {skip: process.platform !== 'win32'}, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin steps '));
  try {
    const script = path.join(dir, 'echo-args.cmd');
    fs.writeFileSync(script, `@"${NODE}" -e "console.log(JSON.stringify(process.argv.slice(1)))" %*\r\n`);
    const r = await runStep({name: 'cmd', cmd: [script, 'a b', 'x"y', '&', 'plain'], timeout_minutes: 1});
    assert.equal(r.ok, true, r.tail);
    assert.deepEqual(JSON.parse(r.tail), ['a b', 'x"y', '&', 'plain']);
    const pct = await runStep({name: 'pct', cmd: [script, '%PATH%'], timeout_minutes: 1});
    assert.equal(pct.ok, false);
    assert.match(pct.tail, /% or !/);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-rerun-')));
// Fails the first time (creates the marker), then passes.
const flakyCode = (marker, failWith) => `
  const fs = require('fs'); const m = ${JSON.stringify(marker)};
  if (fs.existsSync(m)) process.exit(0);
  fs.writeFileSync(m, 'x'); ${failWith}`;

test('@tiers.rerun a step that fails once and then passes is ok, flaky, with two attempts', async () => {
  const dir = tmp();
  try {
    const r = await runSteps([nodeStep('flaky', flakyCode(path.join(dir, 'm'), 'process.exit(1)'))], {rerun: true});
    assert.equal(r.ok, true);
    assert.equal(r.results[0].attempts, 2);
    assert.equal(r.results[0].flaky, true);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('@tiers.rerun a step that always fails is rerun once and then fails', async () => {
  const r = await runSteps([nodeStep('bad', 'process.exit(1)'), nodeStep('never', '')], {rerun: true});
  assert.equal(r.ok, false);
  assert.equal(r.failed.attempts, 2);
  assert.equal(r.failed.flaky, false);
  assert.equal(r.results.length, 1);
});

test('@tiers.rerun a missing program is tried once', async () => {
  const r = await runSteps([{name: 'nope', cmd: ['bobbin-no-such-program-xyz']}], {rerun: true});
  assert.equal(r.ok, false);
  assert.equal(r.failed.attempts, 1);
  assert.equal(r.failed.started, false);
  assert.match(r.failed.tail, /command not found/);
});

test('@tiers.rerun a step killed by SIGKILL on its first run is rerun and flaky', {skip: process.platform === 'win32'}, async () => {
  const dir = tmp();
  try {
    const r = await runSteps([nodeStep('killed', flakyCode(path.join(dir, 'm'), "process.kill(process.pid, 'SIGKILL');"))], {rerun: true});
    assert.equal(r.ok, true);
    assert.equal(r.results[0].attempts, 2);
    assert.equal(r.results[0].flaky, true);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('@tiers.rerun without rerun an always-failing step runs once', async () => {
  const r = await runSteps([nodeStep('bad', 'process.exit(1)')]);
  assert.equal(r.ok, false);
  assert.equal(r.failed.attempts, 1);
  assert.equal(r.failed.flaky, false);
  assert.equal(r.failed.cutOff, false);
});

test('@tiers.rerun a deadline stops a long step early with cutOff and no rerun', async () => {
  const started = Date.now();
  const r = await runSteps(
    [nodeStep('long', 'setTimeout(()=>{},60000)', {timeout_minutes: 1})],
    {rerun: true, deadline: Date.now() + 0.05 * 60000},
  );
  assert.ok(Date.now() - started < 10000);
  assert.equal(r.ok, false);
  assert.equal(r.failed.cutOff, true);
  assert.equal(r.failed.timedOut, true);
  assert.equal(r.failed.attempts, 1);
});

test('@tiers.rerun a step after an expired deadline is cut off and never started', async () => {
  const dir = tmp();
  const marker = path.join(dir, 'started');
  try {
    const r = await runSteps(
      [nodeStep('late', `require('fs').writeFileSync(${JSON.stringify(marker)}, 'x')`)],
      {rerun: true, deadline: Date.now() - 1000},
    );
    assert.equal(r.ok, false);
    assert.equal(r.failed.cutOff, true);
    assert.equal(r.failed.name, 'late');
    assert.equal(r.failed.attempts, 0);
    assert.equal(fs.existsSync(marker), false);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('@tiers.rerun a step that times out on its own limit is not cut off', async () => {
  const r = await runSteps([nodeStep('slow', 'setTimeout(()=>{},60000)', {timeout_minutes: 0.02})], {deadline: Date.now() + 10 * 60000});
  assert.equal(r.failed.timedOut, true);
  assert.equal(r.failed.cutOff, false);
});
