'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  selectComponents, resolveCmd, idSafe, substitute, tailOf, runStep, runSteps,
} = require('../../plugin/lib/steps.js');

const NODE = process.execPath;
const nodeStep = (name, code, extra = {}) => ({ name, cmd: [NODE, '-e', code], timeout_minutes: 1, ...extra });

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
      core: { paths: ['src/**'] },
      web: { paths: ['web/**'] },
      repo: { paths: ['*', 'docs/**'] },
    },
  };
  assert.deepEqual(selectComponents(config, ['src/a/b.js']), ['core']);
  assert.deepEqual(selectComponents(config, ['README.md', 'web/x.ts', 'src/y.js']), ['core', 'web', 'repo']);
  assert.deepEqual(selectComponents(config, []), []);
});

test('@hooks.runner resolveCmd uses the windows and macos overrides only on their platform', () => {
  const step = { name: 't', cmd: ['npm', 'test'], windows: ['npm.cmd', 'test'], macos: ['mac', 'test'] };
  assert.deepEqual(resolveCmd(step, 'win32'), ['npm.cmd', 'test']);
  assert.deepEqual(resolveCmd(step, 'darwin'), ['mac', 'test']);
  assert.deepEqual(resolveCmd(step, 'linux'), ['npm', 'test']);
  assert.deepEqual(resolveCmd({ cmd: ['a'] }, 'win32'), ['a']);
});

test('@hooks.runner substitute fills {id} and {id_safe}', () => {
  assert.equal(idSafe('add-upload.parser'), 'add_upload_parser');
  assert.deepEqual(
    substitute(['-t', '@{id}', '-k', '{id_safe}', 'plain'], 'add-upload.parser'),
    ['-t', '@add-upload.parser', '-k', 'add_upload_parser', 'plain'],
  );
  assert.deepEqual(substitute(['{id}'], undefined), ['{id}']);
});

test('@hooks.runner tailOf keeps the last 60 lines and at most 4 KB', () => {
  const many = Array.from({ length: 100 }, (_, i) => `line ${i}`).join('\n');
  const t = tailOf(many);
  assert.equal(t.split('\n').length, 60);
  assert.match(t, /line 99$/);
  assert.ok(Buffer.byteLength(tailOf('x'.repeat(10000))) <= 4096);
});

test('@hooks.runner a passing step is ok and a failing one returns its exit code and output tail', async () => {
  const ok = await runStep(nodeStep('pass', 'console.log("fine")'), { id: 'a.b' });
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
      { id: 'add-upload.parser', cwd: dir },
    );
    const [args, cwd] = JSON.parse(r.tail);
    assert.deepEqual(args, ['@add-upload.parser', 'add_upload_parser']);
    assert.equal(fs.realpathSync(cwd), dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('@hooks.runner a missing program fails with "command not found"', async () => {
  const r = await runStep({ name: 'nope', cmd: ['bobbin-no-such-program-xyz', '--version'] });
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
    const r = await runStep({ name: 'slow', cmd: [NODE, '-e', parent], timeout_minutes: 0.05 });
    assert.equal(r.ok, false);
    assert.equal(r.timedOut, true);
    assert.match(r.tail, /timed out/);
    assert.ok(Date.now() - started < 30000);
    const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    for (let i = 0; i < 50 && alive(pid); i++) await sleep(100);
    assert.equal(alive(pid), false, 'grandchild still running');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('@hooks.runner a .cmd step on Windows receives its arguments intact', { skip: process.platform !== 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin steps '));
  try {
    const script = path.join(dir, 'echo-args.cmd');
    fs.writeFileSync(script, `@"${NODE}" -e "console.log(JSON.stringify(process.argv.slice(1)))" %*\r\n`);
    const r = await runStep({ name: 'cmd', cmd: [script, 'a b', 'x"y', '&', 'plain'], timeout_minutes: 1 });
    assert.equal(r.ok, true, r.tail);
    assert.deepEqual(JSON.parse(r.tail), ['a b', 'x"y', '&', 'plain']);
    const pct = await runStep({ name: 'pct', cmd: [script, '%PATH%'], timeout_minutes: 1 });
    assert.equal(pct.ok, false);
    assert.match(pct.tail, /% or !/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
