'use strict';
// The tier script end to end: spawned against a temp repository with an epic and a story worktree.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');
const {git} = require('../../plugin/lib/git.js');

const SCRIPT = path.join(__dirname, '..', '..', 'plugin', 'scripts', 'tier.js');
const STORY = 'demo.a';

function write(file, text) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, text);
}

// apiCode: source of the `api` component step; it gets the control folder as its first argument.
function setup(apiCode = 'process.exit(0)') {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-tier-')));
  const ctl = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-tier-ctl-')));
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  git(['config', 'commit.gpgsign', 'false'], repo);
  const node = process.execPath;
  const config = {
    components: {
      core: {
        paths: ['core/**'], tests: 'none',
        component: [{name: 'check', cmd: [node, '-e', 'process.exit(0)']}],
      },
      api: {
        paths: ['api/**'], tests: 'none', depends_on: ['core'],
        component: [{name: 'check', cmd: [node, '-e', apiCode, ctl], timeout_minutes: 1}],
      },
    },
    full: [{name: 'all', cmd: [node, '-e', 'process.exit(0)']}],
  };
  write(path.join(repo, 'bobbin.yaml'), JSON.stringify(config, null, 2)); // JSON is YAML
  write(path.join(repo, 'core', 'a.js'), 'a\n');
  write(path.join(repo, 'api', 'a.js'), 'a\n');
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  write(path.join(repo, '.bobbin', '.gitignore'), '*\n');
  const epic = path.join(repo, '.bobbin', 'epics', 'demo');
  git(['worktree', 'add', '-q', '-b', 'bobbin/demo', epic], repo);
  const wt = path.join(repo, '.bobbin', 'worktrees', STORY);
  git(['worktree', 'add', '-q', '-b', `bobbin-story/${STORY}`, wt, 'bobbin/demo'], repo);
  write(path.join(wt, 'core', 'a.js'), 'changed\n');
  git(['add', '-A'], wt);
  git(['commit', '-q', '-m', 'story'], wt);
  return {repo, ctl, epic, wt};
}

function cleanup(...dirs) {
  for (const d of dirs) fs.rmSync(d, {recursive: true, force: true});
}

function run(repo, args) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], {cwd: repo, encoding: 'utf8'});
  const lines = r.stdout.split('\n').filter(Boolean);
  assert.equal(lines.length, 1, `expected one JSON line, got: ${r.stdout}${r.stderr}`);
  return {status: r.status, out: JSON.parse(lines[0])};
}

const component = ['component', STORY, '--change', 'demo'];

test('@tiers green steps exit 0 and the dependent component runs too', (t) => {
  const {repo, ctl} = setup();
  t.after(() => cleanup(repo, ctl));
  const {status, out} = run(repo, component);
  assert.equal(status, 0);
  assert.equal(out.ok, true);
  assert.equal(out.tier, 'component');
  assert.deepEqual(out.components, ['core', 'api']);
  assert.equal(out.files, 1);
  assert.deepEqual(out.steps.map((s) => [s.component, s.name, s.ok]), [['core', 'check', true], ['api', 'check', true]]);
});

test('@tiers a red api step exits 1 and names the failed step', (t) => {
  const {repo, ctl} = setup("console.error('api is red'); process.exit(1)");
  t.after(() => cleanup(repo, ctl));
  const {status, out} = run(repo, component);
  assert.equal(status, 1);
  assert.equal(out.ok, false);
  assert.equal(out.error, null);
  assert.equal(out.failed.component, 'api');
  assert.equal(out.failed.name, 'check');
  assert.match(out.failed.tail, /api is red/);
  assert.equal(out.steps[1].attempts, 2);
});

test('@tiers a step that fails once and then passes exits 0 and is listed as flaky', (t) => {
  const code = "const f = require('path').join(process.argv[1], 'seen'); const fs = require('fs'); if (fs.existsSync(f)) process.exit(0); fs.writeFileSync(f, ''); process.exit(1)";
  const {repo, ctl} = setup(code);
  t.after(() => cleanup(repo, ctl));
  const {status, out} = run(repo, component);
  assert.equal(status, 0);
  assert.equal(out.ok, true);
  assert.deepEqual(out.flaky, [{component: 'api', name: 'check'}]);
});

test('@tiers a story not rebased on the epic exits 2 and no step runs', (t) => {
  const marker = "require('fs').writeFileSync(require('path').join(process.argv[1], 'ran'), '')";
  const {repo, ctl, epic} = setup(marker);
  t.after(() => cleanup(repo, ctl));
  write(path.join(epic, 'core', 'b.js'), 'b\n');
  git(['add', '-A'], epic);
  git(['commit', '-q', '-m', 'epic moves on'], epic);
  const {status, out} = run(repo, component);
  assert.equal(status, 2);
  assert.equal(out.ok, false);
  assert.match(out.error, /not rebased on bobbin\/demo/);
  assert.equal(fs.existsSync(path.join(ctl, 'ran')), false);
});

test('@tiers full runs the full steps in the epic worktree, and a missing epic worktree exits 2', (t) => {
  const {repo, ctl, epic} = setup();
  t.after(() => cleanup(repo, ctl));
  let r = run(repo, ['full', 'demo']);
  assert.equal(r.status, 0);
  assert.equal(r.out.tier, 'full');
  assert.deepEqual(r.out.steps.map((s) => [s.component, s.name, s.ok]), [[null, 'all', true]]);

  git(['worktree', 'remove', '--force', epic], repo);
  r = run(repo, ['full', 'demo']);
  assert.equal(r.status, 2);
  assert.equal(r.out.ok, false);
  assert.match(r.out.error, /epic worktree not found/);
});

function lockFile(repo) {
  return path.join(repo, '.bobbin', 'full.lock');
}

function writeLock(repo, pid) {
  const now = Date.now();
  write(lockFile(repo), JSON.stringify({
    pid, change: 'other', since: new Date(now).toISOString(), until: new Date(now + 3600000).toISOString(),
  }));
}

test('@full-run-queue a live lock holder makes full exit 3 with waiting and no step', (t) => {
  const {repo, ctl} = setup();
  t.after(() => cleanup(repo, ctl));
  const marker = path.join(ctl, 'ran');
  const config = JSON.parse(fs.readFileSync(path.join(repo, 'bobbin.yaml'), 'utf8'));
  config.full = [{
    name: 'all',
    cmd: [process.execPath, '-e', `require('fs').writeFileSync(${JSON.stringify(marker)}, '')`]
  }];
  write(path.join(repo, 'bobbin.yaml'), JSON.stringify(config));
  writeLock(repo, process.pid);
  const {status, out} = run(repo, ['full', 'demo', '--wait-minutes', '0']);
  assert.equal(status, 3);
  assert.equal(out.waiting, true);
  assert.equal(out.ok, false);
  assert.equal(out.error, null);
  assert.equal(out.holder.change, 'other');
  assert.deepEqual(out.steps, []);
  assert.equal(fs.existsSync(marker), false);
  assert.equal(fs.existsSync(lockFile(repo)), true);
});

test('@full-run-queue a lock of a dead process is taken over and no lock is left', (t) => {
  const {repo, ctl} = setup();
  t.after(() => cleanup(repo, ctl));
  const dead = spawnSync(process.execPath, ['-e', 'process.exit(0)']);
  assert.ok(dead.pid > 0);
  writeLock(repo, dead.pid);
  const {status, out} = run(repo, ['full', 'demo']);
  assert.equal(status, 0, JSON.stringify(out));
  assert.equal(out.waiting, false);
  assert.equal(fs.existsSync(lockFile(repo)), false);
});

test('@full-run-queue after a normal full run no lock file is left', (t) => {
  const {repo, ctl} = setup();
  t.after(() => cleanup(repo, ctl));
  const {status} = run(repo, ['full', 'demo']);
  assert.equal(status, 0);
  assert.equal(fs.existsSync(lockFile(repo)), false);
});

test('@full-run-queue --wait-minutes soon exits 2 with an error', (t) => {
  const {repo, ctl} = setup();
  t.after(() => cleanup(repo, ctl));
  const {status, out} = run(repo, ['full', 'demo', '--wait-minutes', 'soon']);
  assert.equal(status, 2);
  assert.equal(out.ok, false);
  assert.equal(typeof out.error, 'string');
});

test('@tiers a deadline cuts a long step off with exit 1 and its child process is gone', async (t) => {
  const code = "require('fs').writeFileSync(require('path').join(process.argv[1], 'pid'), String(process.pid)); setInterval(Boolean, 1000)";
  const {repo, ctl} = setup(code);
  t.after(() => cleanup(repo, ctl));
  const started = Date.now();
  const {status, out} = run(repo, [...component, '--deadline-minutes', '0.05']);
  assert.equal(status, 1, JSON.stringify(out));
  assert.equal(out.ok, false);
  assert.equal(out.cutOff, true);
  assert.equal(out.failed.name, 'check');
  assert.equal(out.failed.timedOut, true);
  assert.ok(Date.now() - started < 30000, 'the run ended well before the step would have');

  const pid = Number(fs.readFileSync(path.join(ctl, 'pid'), 'utf8'));
  assert.ok(pid > 0);
  let alive = true;
  for (let i = 0; i < 50 && alive; i++) {
    try {
      process.kill(pid, 0);
      await new Promise((resolve) => setTimeout(resolve, 100));
    } catch (err) {
      alive = false;
    }
  }
  assert.equal(alive, false, `the step's process ${pid} is still running`);
});

// A change with one story: an epic worktree, and a story worktree with uncommitted work and a
// tagged test. All steps run `node --test`.
function setupLanding() {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-land-')));
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  git(['config', 'commit.gpgsign', 'false'], repo);
  const steps = [{name: 'unit', cmd: [process.execPath, '--test']}];
  write(path.join(repo, 'bobbin.yaml'), JSON.stringify({
    components: {
      lib: {paths: ['src/**', 'test/**'], tests: ['test/**'], component: steps},
      meta: {paths: ['bobbin.yaml', 'openspec/**'], tests: 'none'},
    },
    full: steps,
  }, null, 2));
  write(path.join(repo, 'openspec', 'changes', 'demo', 'tasks.md'), [
    '## 1. One', 'Story: a', 'Paths: src/**, test/**', 'Acceptance: ok', '', '- [ ] 1.1 first', '',
  ].join('\n'));
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  write(path.join(repo, '.bobbin', '.gitignore'), '*\n');
  const epic = path.join(repo, '.bobbin', 'epics', 'demo');
  git(['worktree', 'add', '-q', '-b', 'bobbin/demo', epic], repo);
  const wt = path.join(repo, '.bobbin', 'worktrees', STORY);
  git(['worktree', 'add', '-q', '-b', `bobbin-story/${STORY}`, wt, 'bobbin/demo'], repo);
  write(path.join(wt, 'src', 'a.js'), 'exports.a = 1;\n');
  write(path.join(wt, 'test', 'a.test.js'),
    "require('node:test')('@demo a', () => require('node:assert').equal(require('../src/a.js').a, 1));\n");
  return {repo, epic, wt};
}

// `node --test` inside a test run skips its files unless the parent's marker is removed.
function runLand(repo, args) {
  const env = {...process.env};
  delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, [SCRIPT, 'land', STORY, '--change', 'demo', ...args],
    {cwd: repo, encoding: 'utf8', env});
  const lines = r.stdout.split('\n').filter(Boolean);
  assert.equal(lines.length, 1, `expected one JSON line, got: ${r.stdout}${r.stderr}`);
  return {status: r.status, out: JSON.parse(lines[0])};
}

const untouched = (repo, wt) => [
  git(['rev-parse', 'bobbin/demo', `bobbin-story/${STORY}`], repo),
  git(['status', '--porcelain', '--untracked-files=all'], wt),
].join('---\n');

test('@epic-land land without --message exits 2 and changes nothing', (t) => {
  const {repo, wt} = setupLanding();
  t.after(() => cleanup(repo));
  const before = untouched(repo, wt);
  const {status, out} = runLand(repo, []);
  assert.equal(status, 2);
  assert.equal(out.ok, false);
  assert.match(out.error, /--message/);
  assert.equal(untouched(repo, wt), before);
});

test('@epic-land land with a blank message exits 2', (t) => {
  const {repo, wt} = setupLanding();
  t.after(() => cleanup(repo));
  const before = untouched(repo, wt);
  const {status, out} = runLand(repo, ['--message', '  ']);
  assert.equal(status, 2);
  assert.equal(out.ok, false);
  assert.match(out.error, /blank/);
  assert.equal(untouched(repo, wt), before);
});

test('@epic-land land in a temp repo merges the story and exits 0', (t) => {
  const {repo, epic, wt} = setupLanding();
  t.after(() => cleanup(repo));
  const {status, out} = runLand(repo, ['--message', 'feat(demo): land a']);
  assert.equal(status, 0, JSON.stringify(out));
  assert.equal(out.landing, true);
  assert.equal(out.ok, true);
  assert.equal(out.stage, null);
  assert.equal(out.merged, true);
  assert.deepEqual(out.component.steps.map((s) => [s.component, s.name, s.ok]), [['lib', 'unit', true]]);
  assert.deepEqual(out.full.steps.map((s) => [s.component, s.name, s.ok]), [[null, 'unit', true]]);
  assert.ok(out.component.ms > 0 && out.full.ms > 0);
  assert.match(git(['log', '-1', '--format=%B'], epic), /^feat\(demo\): land a[\s\S]*Story: demo\.a/);
  assert.equal(fs.existsSync(path.join(epic, 'src', 'a.js')), true);
  assert.equal(fs.existsSync(wt), false);
});

test('@tiers an unknown subcommand and bad arguments exit 2 with an error', (t) => {
  const {repo, ctl} = setup();
  t.after(() => cleanup(repo, ctl));
  for (const args of [['bogus'], [], ['component', STORY], ['full'], ['full', 'demo', '--deadline-minutes', 'soon'], ['full', 'demo', '--what']]) {
    const {status, out} = run(repo, args);
    assert.equal(status, 2, args.join(' '));
    assert.equal(out.ok, false);
    assert.equal(typeof out.error, 'string');
  }
});
