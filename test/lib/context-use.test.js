'use strict';
const {test} = require('node:test');
const assert = require('node:assert');
const {shellItem, fileItem, contextUse} = require('../../plugin/lib/context-use.js');

const posix = {platform: 'linux'};
const win = {platform: 'win32'};
const MAIN = '/repo/app';

const result = (tool, path, chars, at, failed = false) => ({tool, path, chars, at, failed});
const record = (contexts, results = [], resets = []) => ({contexts, resets, results});
const use = (workers, conductors = []) => contextUse({main: MAIN, workers, conductors, ...posix});
const find = (rows, item, role = 'worker') => rows.find((r) => r.role === role && r.item === item);

test('@report-worker-effort paths of worktrees and changes are joined', () => {
  const p = (file) => fileItem(file, MAIN, posix);
  assert.strictEqual(p('/repo/app/src/config.js'), 'src/config.js');
  assert.strictEqual(p('/repo/app/.bobbin/worktrees/add-upload.parser/src/config.js'), 'src/config.js');
  assert.strictEqual(p('/repo/app/.bobbin/epics/add-upload/src/config.js'), 'src/config.js');
  assert.strictEqual(p('/repo/app/openspec/changes/add-upload/design.md'), 'design.md of the change');
  assert.strictEqual(p('/repo/app/openspec/changes/archive/2026-01-02-other/design.md'), 'design.md of the change');
  assert.strictEqual(p('/repo/app/.bobbin/worktrees/a.b/openspec/changes/a/tasks.md'), 'tasks.md of the change');
  assert.strictEqual(p('src/config.js'), 'src/config.js');
  assert.strictEqual(fileItem('config.js', MAIN, {...posix, dir: '/repo/app/.bobbin/worktrees/a.b/src'}),
    'src/config.js');

  const w = (file) => fileItem(file, 'D:\\repo\\App', win);
  assert.strictEqual(w('D:\\repo\\App\\.bobbin\\worktrees\\a.b\\src\\config.js'), 'src/config.js');
  assert.strictEqual(w('d:\\REPO\\app\\src\\config.js'), 'src/config.js');
  assert.strictEqual(w('/d/repo/App/src/config.js'), 'src/config.js');
  assert.strictEqual(w('D:/repo/App/openspec/changes/add-upload/design.md'), 'design.md of the change');

  const rows = use(['a.b', 'a.c', 'a.d'].map((id) => record([100, 100], [
    result('read', `${MAIN}/.bobbin/worktrees/${id}/src/config.js`, 40, 1),
  ])));
  assert.strictEqual(find(rows, 'src/config.js').used, 3);

  const designs = use([record([100, 100], [
    result('read', `${MAIN}/openspec/changes/one/design.md`, 40, 1),
    result('read', `${MAIN}/openspec/changes/two/design.md`, 40, 1),
  ])]);
  assert.strictEqual(find(designs, 'design.md of the change').used, 2);
});

test('@report-worker-effort a file outside the repository has no row', () => {
  assert.strictEqual(fileItem('/tmp/notes.txt', MAIN, posix), null);
  assert.strictEqual(fileItem('/repo/app-other/x.js', MAIN, posix), null);
  assert.strictEqual(fileItem('../secret.txt', MAIN, posix), null);
  assert.strictEqual(fileItem('/repo/App/x.js', MAIN, posix), null);
  assert.strictEqual(fileItem('/repo/app/.bobbin/run/state.json', MAIN, posix), null);
  assert.strictEqual(fileItem('C:\\Users\\someone\\AppData\\Local\\Temp\\x.log', 'D:\\repo\\app', win), null);
  assert.strictEqual(fileItem(undefined, MAIN, posix), null);

  const rows = use([record([100, 100], [result('read', '/tmp/notes.txt', 400, 1)])]);
  assert.strictEqual(find(rows, 'read').used, 1);
  assert.deepStrictEqual(rows.filter((r) => r.kind === 'file'), []);
});

test('@report-worker-effort a shell command shows only its program', () => {
  const cases = {
    'cd app && npm test -- --token abc': 'shell: npm',
    'cd "D:\\my repo\\app" && node --test': 'shell: node',
    "cd '/repo/my app' && git status": 'shell: git',
    'TOKEN=abc npm run build': 'shell: npm',
    'A="x y" B=\'z\' /usr/bin/python3 run.py': 'shell: python3',
    'TOKEN=$(cat secret.txt) curl https://example.test': 'shell: curl',
    'export CI=1 && make all': 'shell: make',
    'TOKEN=$(get $(pwd) secret) curl x': 'shell: curl',
    'TOKEN=my\\ secret curl x': 'shell: curl',
    '$env:CI = "1"; dotnet test': 'shell: dotnet',
    '"C:\\Program Files\\nodejs\\node.exe" x.js --key abc': 'shell: node',
    '& "C:\\tools\\openspec.cmd" list': 'shell: openspec',
    './build.ps1 -Secret abc': 'shell: build',
    'TOKEN="unfinished secret': 'shell: other',
    '': 'shell: other',
  };
  for (const [command, item] of Object.entries(cases)) assert.strictEqual(shellItem(command), item, command);

  assert.strictEqual(shellItem('node "C:/Users/a b/.claude/plugins/cache/bandii/bobbin/1.0.0/scripts/tier.js" land x.y'),
    'Bobbin scripts');
  assert.strictEqual(shellItem('cd /repo && node /x/node_modules/@bandii/bobbin/generated/scripts/epic.js status'),
    'Bobbin scripts');
  assert.strictEqual(shellItem('node scripts/report.js'), 'shell: node');
});

test('@report-worker-effort the starting context counts for every call', () => {
  const rows = use([record([30000, 50000, 70000])]);
  assert.deepStrictEqual(rows, [{
    role: 'worker', kind: 'start', item: 'starting context', used: 1, failed: null, tokens: 30000, share: 0.6,
  }]);
  // Never more than the context of the call, as after a compaction.
  assert.strictEqual(use([record([100, 50])])[0].share, 1);
});

test('@report-worker-effort an early result weighs more than a late one', () => {
  const contexts = new Array(11).fill(10000);
  const rows = use([record(contexts, [
    result('read', `${MAIN}/early.js`, 8000, 1),
    result('read', `${MAIN}/late.js`, 8000, 10),
  ])]);
  assert.strictEqual(find(rows, 'early.js').share, 20000 / 110000);
  assert.strictEqual(find(rows, 'late.js').share, 2000 / 110000);
  assert.strictEqual(find(rows, 'early.js').tokens, 2000);
  assert.strictEqual(find(rows, 'read').used, 2);
});

test('@report-worker-effort a compaction ends the share of a result', () => {
  const contexts = new Array(8).fill(1000);
  const rows = use([record(contexts, [result('read', `${MAIN}/a.js`, 400, 1)], [3])]);
  assert.strictEqual(find(rows, 'a.js').share, 200 / 8000);
});

test('@report-worker-effort small rows appear only when they fail', () => {
  const failedEdits = (n, path) => Array.from({length: n}, () => result('edit', path, 0, 1, true));
  const rows = use([record([100000, 100000], [
    result('grep-like', null, 1600, 1), // 0.2%
    result('exact', null, 8000, 1), // 1%
    ...failedEdits(10, `${MAIN}/src/report.js`),
    result('read', `${MAIN}/src/report.js`, 6400, 1), // 0.8%
    ...failedEdits(2, `${MAIN}/twice.js`),
  ])]);
  assert.strictEqual(find(rows, 'grep-like'), undefined);
  assert.strictEqual(find(rows, 'exact').share, 0.01);
  assert.strictEqual(find(rows, 'edit').failed, 12);
  assert.strictEqual(find(rows, 'src/report.js').failed, 10);
  assert.strictEqual(find(rows, 'src/report.js').used, 1);
  assert.strictEqual(find(rows, 'twice.js'), undefined);
});

test('@report-worker-effort shell failures are not counted', () => {
  const rows = use([record([1000, 1000], [
    result('shell: npm', null, 4000, 1, true),
    result('Bobbin scripts', null, 4000, 1, true),
    ...Array.from({length: 5}, () => result('shell: git', null, 0, 1, true)),
  ])]);
  assert.strictEqual(find(rows, 'shell: npm').failed, null);
  assert.strictEqual(find(rows, 'Bobbin scripts').failed, null);
  assert.strictEqual(find(rows, 'shell: git'), undefined);
});

test('@report-worker-effort at most five tools and five files per role', () => {
  const results = [];
  for (let i = 1; i <= 7; i++) {
    results.push(result(`tool${i}`, null, i * 4000, 1));
    results.push(result('read', `${MAIN}/f${i}.js`, i * 4000, 1));
  }
  results.push(result('b', null, 100000, 1), result('a', null, 100000, 1));
  const one = record([100000, 100000], results);
  const rows = use([one], [record([5000], [])]);

  const kinds = (kind) => rows.filter((r) => r.role === 'worker' && r.kind === kind).map((r) => r.item);
  assert.deepStrictEqual(kinds('tool'), ['read', 'a', 'b', 'tool7', 'tool6']);
  assert.deepStrictEqual(kinds('file'), ['f7.js', 'f6.js', 'f5.js', 'f4.js', 'f3.js']);
  assert.strictEqual(rows[0].item, 'starting context');
  const shares = rows.slice(1, 11).map((r) => r.share);
  assert.deepStrictEqual(shares, [...shares].sort((x, y) => y - x));
  assert.deepStrictEqual(rows.slice(11).map((r) => [r.role, r.item]), [['conductor', 'starting context']]);
});
