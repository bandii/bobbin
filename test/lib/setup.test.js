'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {git} = require('../../plugin/lib/git.js');
const yaml = require('../../plugin/lib/vendor/js-yaml.js');
const {
  checkSetup,
  prepare,
  STORY_RULES,
  STORY_SNIPPET,
  LESSONS_RULE,
  LESSONS_SNIPPET
} = require('../../plugin/lib/setup.js');

const TESTED = JSON.parse(fs.readFileSync(path.join(__dirname, '../../plugin/tested-versions.json'), 'utf8'));

const YAML = `components:
  all:
    paths: ["**"]
    tests: none
`;

function tempHome(t, skills = ['openspec-propose', 'openspec-archive-change']) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'setup-home-')));
  t.after(() => fs.rmSync(home, {recursive: true, force: true}));
  for (const s of skills) {
    fs.mkdirSync(path.join(home, '.claude', 'skills', s), {recursive: true});
    fs.writeFileSync(path.join(home, '.claude', 'skills', s, 'SKILL.md'), '# s\n');
  }
  return home;
}

function repoWith(t, files = {'bobbin.yaml': YAML}) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'setup-repo-')));
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 't@example.com'], repo);
  git(['config', 'user.name', 't'], repo);
  git(['config', 'commit.gpgsign', 'false'], repo);
  fs.writeFileSync(path.join(repo, 'README.md'), '# r\n');
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repo, name)), {recursive: true});
    fs.writeFileSync(path.join(repo, name), text);
  }
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  return repo;
}

// A fake run: versions by program name; a missing program fails.
function fakeRun(versions = {}) {
  const all = {git: 'git version 2.47.0', openspec: TESTED.openspec, ...versions};
  return (argv) => (all[argv[0]] ? {ok: true, stdout: `${all[argv[0]]}\n`, stderr: ''} : {
    ok: false,
    stdout: '',
    stderr: ''
  });
}

function check(t, extra = {}, repo = repoWith(t)) {
  return checkSetup(repo, {home: tempHome(t), env: {}, run: fakeRun(), nodeVersion: TESTED.node, ...extra});
}

const item = (r, id) => r.machine.find((m) => m.id === id);

test('@setup-command machine: all ready', (t) => {
  const r = check(t);
  assert.deepEqual(r.machine.map((m) => [m.id, m.state]), [
    ['git', 'ready'], ['node', 'ready'], ['openspec', 'ready'], ['openspec-skills', 'ready'],
  ]);
  assert.equal(r.machineReady, true);
  assert.equal(r.ok, true);
});

test('@setup-without-installer machine: each item that is not ready has exactly its fix', (t) => {
  const run = fakeRun({git: '', openspec: ''});
  const r = checkSetup(repoWith(t), {home: tempHome(t, []), env: {}, run, nodeVersion: '10.0.0'});
  const fixes = Object.fromEntries(r.machine.map((m) => [m.id, m.fix]));
  assert.deepEqual(fixes, {
    git: 'install Git from https://git-scm.com/downloads',
    node: `install Node.js ${TESTED.node} or newer from https://nodejs.org/en/download`,
    openspec: `npm install -g @fission-ai/openspec@${TESTED.openspec}`,
    'openspec-skills': 'openspec init --tools claude --scope global --no-animation --no-copilot-cloud',
  });
  assert.equal(r.machineReady, false);
  const missingNode = checkSetup(repoWith(t), {home: tempHome(t), env: {}, run: fakeRun(), nodeVersion: 'none'});
  assert.equal(item(missingNode, 'node').fix, fixes.node);
  for (const fix of Object.values(fixes)) assert.doesNotMatch(fix, /install\/|Bobbin repository/);
});

test('@setup-without-installer machine: ready items have no fix', (t) => {
  for (const m of check(t).machine) assert.equal(m.fix, undefined);
});

test('@setup-command machine: Node.js below the tested version is too-old', (t) => {
  const r = check(t, {nodeVersion: '10.0.0'});
  assert.equal(item(r, 'node').state, 'too-old');
  assert.ok(item(r, 'node').fix);
  assert.equal(r.machineReady, false);
});

test('@setup-command machine: older openspec is other-version, newer is newer, both still ready', (t) => {
  const fix = `npm install -g @fission-ai/openspec@${TESTED.openspec}`;
  const older = check(t, {run: fakeRun({openspec: '0.1.0'})});
  assert.equal(item(older, 'openspec').state, 'other-version');
  assert.equal(item(older, 'openspec').found, '0.1.0');
  assert.match(item(older, 'openspec').fix, new RegExp(fix.replace(/\./g, '\\.')));
  assert.equal(older.machineReady, true);
  const newer = check(t, {run: fakeRun({openspec: '99.0.0'})});
  assert.equal(item(newer, 'openspec').state, 'newer');
  assert.match(item(newer, 'openspec').fix, new RegExp(fix.replace(/\./g, '\\.')));
  assert.equal(newer.machineReady, true);
});

test('@setup-command machine: git missing blocks', (t) => {
  const r = check(t, {run: fakeRun({git: ''})});
  assert.equal(item(r, 'git').state, 'missing');
  assert.equal(r.machineReady, false);
});

test('@setup-command openspec initialized and skills', (t) => {
  const repo = repoWith(t);
  const none = checkSetup(repo, {home: tempHome(t, []), env: {}, run: fakeRun(), nodeVersion: TESTED.node});
  assert.deepEqual(none.openspec, {initialized: false, skills: false});
  assert.equal(item(none, 'openspec-skills').state, 'missing');
  fs.mkdirSync(path.join(repo, 'openspec'));
  fs.writeFileSync(path.join(repo, 'openspec', 'config.yaml'), 'schema: spec-driven\n');
  const r = checkSetup(repo, {home: tempHome(t), env: {}, run: fakeRun(), nodeVersion: TESTED.node});
  assert.deepEqual(r.openspec, {initialized: true, skills: true});
});

test('@setup-command storyRule present after the snippet is added', (t) => {
  const repo = repoWith(t);
  fs.mkdirSync(path.join(repo, 'openspec'));
  const file = path.join(repo, 'openspec', 'config.yaml');
  fs.writeFileSync(file, 'schema: spec-driven\n');
  assert.equal(check(t, {}, repo).storyRule.present, false);
  const r0 = check(t, {}, repo);
  assert.equal(r0.storyRule.snippet, STORY_SNIPPET);
  fs.writeFileSync(file, `schema: spec-driven\nrules:\n  tasks:\n${STORY_SNIPPET}`);
  assert.equal(check(t, {}, repo).storyRule.present, true);
  assert.deepEqual(yaml.load(fs.readFileSync(file, 'utf8')).rules.tasks, STORY_RULES);
});

test('@setup-command @no-follow-up-section STORY_RULES equal the first three tasks rules of this repository', (t) => {
  const data = yaml.load(fs.readFileSync(path.join(__dirname, '../../openspec/config.yaml'), 'utf8'));
  assert.deepEqual(STORY_RULES, data.rules.tasks.slice(0, 3));
});

test('@no-follow-up-section the first story rule forbids a follow-up section and names design.md', () => {
  assert.ok(STORY_RULES[0].includes('## Workflow follow-up'));
  assert.ok(STORY_RULES[0].includes('design.md'));
  const data = yaml.load(`schema: spec-driven\nrules:\n  tasks:\n${STORY_SNIPPET}`);
  assert.deepEqual(data.rules.tasks, STORY_RULES);
});

test('@lessons-learned LESSONS_RULE equals the last tasks rule of this repository', () => {
  const data = yaml.load(fs.readFileSync(path.join(__dirname, '../../openspec/config.yaml'), 'utf8'));
  assert.equal(LESSONS_RULE, data.rules.tasks[data.rules.tasks.length - 1]);
});

test('@lessons-learned lessonsRule is absent without the rule and present with it', (t) => {
  const repo = repoWith(t);
  fs.mkdirSync(path.join(repo, 'openspec'));
  const file = path.join(repo, 'openspec', 'config.yaml');
  fs.writeFileSync(file, `schema: spec-driven\nrules:\n  tasks:\n${STORY_SNIPPET}`);
  const r0 = check(t, {}, repo);
  assert.deepEqual(r0.lessonsRule, {present: false, snippet: LESSONS_SNIPPET});
  fs.writeFileSync(file, `schema: spec-driven\nrules:\n  tasks:\n${STORY_SNIPPET}${LESSONS_SNIPPET}`);
  assert.equal(check(t, {}, repo).lessonsRule.present, true);
});

test('@lessons-learned the lessons snippet after the story snippet loads as four rules in order', () => {
  const data = yaml.load(`schema: spec-driven\nrules:\n  tasks:\n${STORY_SNIPPET}${LESSONS_SNIPPET}`);
  assert.deepEqual(data.rules.tasks, [...STORY_RULES, LESSONS_RULE]);
  assert.equal(data.rules.tasks.length, 4);
});

test('@setup-command bobbinDir before and after prepare, second prepare changes nothing', (t) => {
  const repo = repoWith(t);
  assert.deepEqual(check(t, {}, repo).bobbinDir, {gitignore: false, ignored: false});
  const gitignoreBefore = fs.existsSync(path.join(repo, '.gitignore'));
  const first = prepare(repo);
  assert.deepEqual(first, {ok: true, created: true, ignored: true});
  assert.deepEqual(check(t, {}, repo).bobbinDir, {gitignore: true, ignored: true});
  const status = git(['status', '--porcelain'], repo);
  const second = prepare(repo);
  assert.deepEqual(second, {ok: true, created: false, ignored: true});
  assert.equal(git(['status', '--porcelain'], repo), status);
  assert.equal(fs.readFileSync(path.join(repo, '.bobbin', '.gitignore'), 'utf8'), '*\n');
  assert.equal(fs.existsSync(path.join(repo, '.gitignore')), gitignoreBefore);
});

test('@setup-command a user rule that ignores .bobbin/ counts', (t) => {
  const repo = repoWith(t);
  fs.writeFileSync(path.join(repo, '.gitignore'), '.bobbin/\n');
  assert.deepEqual(check(t, {}, repo).bobbinDir, {gitignore: false, ignored: true});
});

const PERM_YAML = `components:
  all:
    paths: ["**"]
    tests: none
    story:
      - name: test
        cmd: ["node", "--test", "test/*.test.js"]
    component:
      - name: all
        cmd: ["npm", "test"]
mcp: [context7, github/get_file_contents]
`;

test('@setup-command permissions: fixed rules, programs and MCP once each, in order', (t) => {
  const repo = repoWith(t, {'bobbin.yaml': PERM_YAML});
  const r = check(t, {}, repo);
  assert.equal(r.config.ok, true, JSON.stringify(r.config.errors));
  assert.deepEqual(r.permissions.map((p) => p.rule), [
    'Edit(/.bobbin/worktrees/**)', 'Bash(cd:*)', 'Bash(node:*)', 'Bash(git:*)', 'Bash(npm:*)',
    'mcp__context7', 'mcp__github__get_file_contents',
  ]);
  assert.ok(r.permissions.every((p) => p.present === false));
});

test('@setup-command permissions: a rule in settings.local.json is present', (t) => {
  const repo = repoWith(t, {'bobbin.yaml': PERM_YAML});
  fs.mkdirSync(path.join(repo, '.claude'));
  fs.writeFileSync(path.join(repo, '.claude', 'settings.local.json'), JSON.stringify({permissions: {allow: ['Bash(npm:*)']}}));
  const r = check(t, {}, repo);
  assert.deepEqual(r.permissions.filter((p) => p.present).map((p) => p.rule), ['Bash(npm:*)']);
});

test('@setup-command CLAUDE_CONFIG_DIR moves the skills and the user settings setup looks in', (t) => {
  const repo = repoWith(t, {'bobbin.yaml': PERM_YAML});
  const custom = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'setup-cfg-')));
  t.after(() => fs.rmSync(custom, {recursive: true, force: true}));
  for (const skill of ['openspec-propose', 'openspec-archive-change']) {
    fs.mkdirSync(path.join(custom, 'skills', skill), {recursive: true});
    fs.writeFileSync(path.join(custom, 'skills', skill, 'SKILL.md'), '# s\n');
  }
  fs.writeFileSync(path.join(custom, 'settings.json'), JSON.stringify({permissions: {allow: ['Bash(npm:*)']}}));
  const opts = {home: tempHome(t, []), run: fakeRun(), nodeVersion: TESTED.node};
  const r = checkSetup(repo, {...opts, env: {CLAUDE_CONFIG_DIR: custom}});
  assert.equal(r.openspec.skills, true);
  assert.equal(item(r, 'openspec-skills').state, 'ready');
  assert.deepEqual(r.permissions.filter((p) => p.present).map((p) => p.rule), ['Bash(npm:*)']);
  // without the variable the same home folder has neither
  const plain = checkSetup(repo, {...opts, env: {}});
  assert.equal(plain.openspec.skills, false);
  assert.deepEqual(plain.permissions.filter((p) => p.present), []);
});

test('@setup-command permissions: a missing bobbin.yaml gives only the fixed rules', (t) => {
  const repo = repoWith(t, {});
  const r = check(t, {}, repo);
  assert.equal(r.config.exists, false);
  assert.equal(r.config.ok, false);
  assert.deepEqual(r.permissions.map((p) => p.rule), ['Edit(/.bobbin/worktrees/**)', 'Bash(cd:*)', 'Bash(node:*)', 'Bash(git:*)']);
});

test('@worker-skills skill rules: one per name, deduplicated, none without skills', (t) => {
  const repo = repoWith(t, {'bobbin.yaml': `${PERM_YAML}skills:\n  worker: [db-migration, "my-plugin:api-style"]\n  planning: ["my-plugin:api-style", doc-review]\n`});
  const r = check(t, {}, repo);
  assert.equal(r.config.ok, true, JSON.stringify(r.config.errors));
  const rules = r.permissions.map((p) => p.rule);
  for (const name of ['db-migration', 'my-plugin:api-style', 'doc-review']) {
    assert.equal(rules.filter((x) => x === `Skill(${name})`).length, 1, name);
  }
  const plain = check(t, {}, repoWith(t, {'bobbin.yaml': PERM_YAML}));
  assert.ok(!plain.permissions.some((p) => p.rule.startsWith('Skill(')));
});

test('@setup-command mcp: missing, unlisted and none', (t) => {
  const repo = repoWith(t, {'bobbin.yaml': `${YAML}mcp: [context7, playwright]\n`});
  const r = check(t, {servers: ['context7', 'jetbrains']}, repo);
  assert.deepEqual(r.mcp, {missing: ['playwright'], unlisted: ['jetbrains'], none: false});
  const none = check(t, {servers: []}, repo);
  assert.equal(none.mcp.none, true);
  assert.deepEqual(none.mcp.missing, ['context7', 'playwright']);
  assert.equal(check(t, {}, repo).mcp, null);
});

test('@ownership-check-scope checkSetup reports an unowned file as a config warning', (t) => {
  const yamlText = 'components:\n  app:\n    paths: ["src/**"]\n    tests: none\n';
  const repo = repoWith(t, {'bobbin.yaml': yamlText, 'src/a.js': 'x\n'});
  const r = check(t, {}, repo);
  assert.equal(r.config.ok, true);
  assert.ok(r.config.warnings.some((w) => w.code === 'unowned-file'));
});

test('@setup-command check changes no file', (t) => {
  const repo = repoWith(t);
  const before = git(['status', '--porcelain', '--ignored'], repo);
  check(t, {}, repo);
  assert.equal(git(['status', '--porcelain', '--ignored'], repo), before);
  assert.equal(fs.existsSync(path.join(repo, '.bobbin')), false);
});

test('one OpenSpec skill alone counts as missing', (t) => {
  for (const skill of ['openspec-propose', 'openspec-archive-change']) {
    const r = checkSetup(repoWith(t), {home: tempHome(t, [skill]), env: {}, run: fakeRun(), nodeVersion: TESTED.node});
    assert.equal(r.openspec.skills, false, skill);
    assert.equal(r.machine.find((m) => m.id === 'openspec-skills').state, 'missing', skill);
  }
});

// Records every path the fs module is asked about while `fn` runs.
function pathsRead(t, fn) {
  const seen = [];
  const mocks = ['existsSync', 'readFileSync', 'readdirSync', 'statSync', 'lstatSync', 'openSync'].map((name) => {
    const real = fs[name];
    return t.mock.method(fs, name, (p, ...rest) => {
      seen.push(String(p).replace(/\\/g, '/'));
      return real(p, ...rest);
    });
  });
  try {
    return {result: fn(), seen};
  } finally {
    for (const m of mocks) m.mock.restore();
  }
}

test('@add-opencode-support host: without it the Claude fix, rules and folders are used', (t) => {
  const repo = repoWith(t, {'bobbin.yaml': PERM_YAML});
  const opts = {home: tempHome(t, []), env: {}, run: fakeRun(), nodeVersion: TESTED.node};
  const {result: r, seen} = pathsRead(t, () => checkSetup(repo, opts));
  assert.deepEqual(checkSetup(repo, {...opts, host: undefined}), r);
  assert.equal(item(r, 'openspec-skills').fix, 'openspec init --tools claude --scope global --no-animation --no-copilot-cloud');
  assert.equal(r.openspec.skills, false);
  assert.deepEqual(r.permissions.map((p) => p.rule), [
    'Edit(/.bobbin/worktrees/**)', 'Bash(cd:*)', 'Bash(node:*)', 'Bash(git:*)', 'Bash(npm:*)',
    'mcp__context7', 'mcp__github__get_file_contents',
  ]);
  assert.ok(seen.some((p) => p.includes('/.claude/skills/')));
  assert.ok(seen.some((p) => p.endsWith('/.claude/settings.json')));
});

test('@add-opencode-support host: replaces the checks and reads no Claude folder', (t) => {
  const repo = repoWith(t, {'bobbin.yaml': PERM_YAML});
  fs.mkdirSync(path.join(repo, '.claude'));
  fs.writeFileSync(path.join(repo, '.claude', 'settings.json'), JSON.stringify({permissions: {allow: ['Bash(npm:*)']}}));
  const custom = path.join(repo, 'claude-config');
  const home = tempHome(t);
  const env = {CLAUDE_CONFIG_DIR: custom};
  const calls = [];
  const host = {
    skillsInstalled: (...args) => (calls.push(['skills', ...args]), false),
    skillsFix: 'install the skills of this host',
    presentRules: (...args) => (calls.push(['present', ...args]), [{action: 'edit', resource: 'a'}]),
    neededRules: (config) => (calls.push(['needed', config.mcp.length]), [
      {action: 'edit', resource: 'a'}, {action: 'shell', resource: 'b'},
    ]),
  };
  const {result: r, seen} = pathsRead(t, () => checkSetup(repo, {home, env, run: fakeRun(), nodeVersion: TESTED.node, host}));
  assert.deepEqual(seen.filter((p) => p.includes('/.claude') || p.includes('claude-config')), []);
  assert.equal(r.openspec.skills, false);
  assert.deepEqual(item(r, 'openspec-skills'), {id: 'openspec-skills', state: 'missing', fix: 'install the skills of this host'});
  assert.deepEqual(r.permissions, [
    {rule: {action: 'edit', resource: 'a'}, present: true},
    {rule: {action: 'shell', resource: 'b'}, present: false},
  ]);
  assert.deepEqual(calls, [['skills', repo, {home, env}], ['present', repo, {home, env}], ['needed', 2]]);
  const ready = checkSetup(repo, {home, env, run: fakeRun(), nodeVersion: TESTED.node, host: {...host, skillsInstalled: () => true}});
  assert.equal(item(ready, 'openspec-skills').state, 'ready');
  assert.equal(ready.openspec.skills, true);
});
