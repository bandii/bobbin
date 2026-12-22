'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {git} = require('../../plugin/lib/git.js');
const S = require('../../plugin/lib/epic-start.js');
const P = require('../../plugin/lib/epic-prepare.js');

// --- helpers ------------------------------------------------------------------------------

const YAML = (extra = '') => `notes: Top level note
test_tagging: Put {id} or {id_safe} in the test name
${extra}components:
  app:
    paths: ["src/**"]
    tests: none
    notes:
      file: src/app-notes.md
    story:
      - name: unit
        cmd: ["node", "--test", "--test-name-pattern={id_safe}"]
    component:
      - name: comp
        cmd: ["node", "--test"]
  meta:
    paths: ["bobbin.yaml", "openspec/**"]
    tests: none
`;

function tasks(groups) {
  return groups.map((g) => `## ${g.key}\nStory: ${g.key}\nPaths: ${g.paths}\n${g.depends ? `Depends: ${g.depends}\n` : ''}Acceptance: ok\n\n- [ ] 1.1 do ${g.key}\n`).join('\n');
}

// A repo with a started epic. opts: groups, yaml, single
function tempEpic({groups, extra = '', tasksText} = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'epic-prepare-')));
  const g = (a) => git(a, dir);
  g(['init', '-q']);
  g(['config', 'user.name', 'T']);
  g(['config', 'user.email', 't@example.com']);
  g(['config', 'commit.gpgsign', 'false']);
  fs.mkdirSync(path.join(dir, 'openspec/changes/demo'), {recursive: true});
  fs.mkdirSync(path.join(dir, 'src'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'bobbin.yaml'), YAML(extra));
  fs.writeFileSync(path.join(dir, 'src/app-notes.md'), 'app notes\n');
  fs.writeFileSync(path.join(dir, 'src/x.txt'), 'x\n');
  fs.writeFileSync(path.join(dir, 'openspec/changes/demo/tasks.md'),
    tasksText || tasks(groups || [{key: 'one', paths: 'src/one/**'}, {
      key: 'two',
      paths: 'src/two/**',
      depends: 'one'
    }]));
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'init']);
  const r = S.start(dir, 'demo', {});
  assert.equal(r.ok, true, JSON.stringify(r));
  return dir;
}

const cleanup = (dir) => {
  try {
    fs.rmSync(dir, {recursive: true, force: true});
  } catch { /* best effort */
  }
};

function gateFile(dir, name, data) {
  const d = path.join(dir, '.bobbin', 'gate');
  fs.mkdirSync(d, {recursive: true});
  fs.writeFileSync(path.join(d, name), JSON.stringify(data));
  return path.join(d, name);
}

// A commit on the epic branch, made in the epic worktree.
function epicCommit(dir, file, text) {
  const epic = path.join(dir, '.bobbin', 'epics', 'demo');
  fs.writeFileSync(path.join(epic, file), text);
  git(['add', '-A'], epic);
  git(['commit', '-q', '-m', `add ${file}`], epic);
  return git(['rev-parse', 'HEAD'], epic).trim();
}

// --- prepare ----------------------------------------------------------------------------

test('@epic-execution single-story change gets its worktree next to the epic without a clash', () => {
  const dir = tempEpic({tasksText: '## 1. Only\nPaths: src/**\n\n- [ ] 1.1 do it\n'});
  try {
    const epic = path.join(dir, '.bobbin', 'epics', 'demo');
    const r = P.prepare(dir, 'demo', 'demo');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.worktree, path.join(dir, '.bobbin', 'worktrees', 'demo'));
    assert.ok(fs.existsSync(path.join(r.worktree, 'src/x.txt')));
    assert.ok(fs.existsSync(epic));
    assert.equal(git(['branch', '--show-current'], r.worktree).trim(), 'bobbin-story/demo');
    assert.equal(r.base, git(['rev-parse', 'bobbin/demo'], dir).trim());
    assert.deepEqual(r.paths, ['src/**']);
    assert.deepEqual(r.model, {worker: 'sonnet', escalator: 'opus'});
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution stale counter from an earlier attempt is removed', () => {
  const dir = tempEpic();
  try {
    const stale = gateFile(dir, 'agent-1.json', {failures: 3, exhausted: true, story: 'demo.one'});
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(!fs.existsSync(stale));
    assert.deepEqual(r.cleared, ['agent-1.json']);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution parallel stories keep the count file of another story', () => {
  const dir = tempEpic();
  try {
    const other = gateFile(dir, 'agent-2.json', {failures: 3, exhausted: true, story: 'demo.two'});
    const orphan = gateFile(dir, 'agent-3.json', {failures: 1, exhausted: false, story: null});
    const mine = gateFile(dir, 'agent-1.json', {failures: 3, exhausted: true, story: 'demo.one'});
    assert.equal(P.prepare(dir, 'demo', 'demo.one').ok, true);
    assert.ok(fs.existsSync(other));
    assert.ok(fs.existsSync(orphan));
    assert.ok(!fs.existsSync(mine));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution dependent story starts from the epic tip with the earlier commit', () => {
  const dir = tempEpic();
  try {
    const tip = epicCommit(dir, 'src/one.txt', 'from story one\n');
    const r = P.prepare(dir, 'demo', 'demo.two');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.base, tip);
    assert.equal(fs.readFileSync(path.join(r.worktree, 'src/one.txt'), 'utf8').replace(/\r\n/g, '\n'), 'from story one\n');
    assert.equal(git(['rev-parse', 'HEAD'], r.worktree).trim(), tip);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution refuses when the worktree exists and leaves its work untouched', () => {
  const dir = tempEpic();
  try {
    const r1 = P.prepare(dir, 'demo', 'demo.one');
    fs.writeFileSync(path.join(r1.worktree, 'src/work.txt'), 'work\n');
    git(['add', '-A'], r1.worktree);
    git(['commit', '-q', '-m', 'work'], r1.worktree);
    fs.writeFileSync(path.join(r1.worktree, 'src/dirty.txt'), 'dirty\n');
    const head = git(['rev-parse', 'HEAD'], r1.worktree);
    const stale = gateFile(dir, 'agent-1.json', {failures: 1, exhausted: false, story: 'demo.one'});

    const r2 = P.prepare(dir, 'demo', 'demo.one');
    assert.equal(r2.ok, false);
    assert.equal(r2.stage, 'worktree-exists');
    assert.equal(git(['rev-parse', 'HEAD'], r1.worktree), head);
    assert.equal(fs.readFileSync(path.join(r1.worktree, 'src/dirty.txt'), 'utf8'), 'dirty\n');
    assert.ok(fs.existsSync(stale));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution a leftover branch without a worktree is replaced', () => {
  const dir = tempEpic();
  try {
    git(['branch', 'bobbin-story/demo.one', 'HEAD'], dir);
    const tip = epicCommit(dir, 'src/new.txt', 'n\n');
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(git(['rev-parse', 'HEAD'], r.worktree).trim(), tip);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution discard removes worktree, branch and own count files', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    const mine = gateFile(dir, 'a.json', {failures: 1, exhausted: false, story: 'demo.one'});
    const other = gateFile(dir, 'b.json', {failures: 1, exhausted: false, story: 'demo.two'});
    const d = P.discard(dir, 'demo', 'demo.one');
    assert.equal(d.ok, true, JSON.stringify(d));
    assert.ok(!fs.existsSync(r.worktree));
    assert.equal(git(['branch', '--list', 'bobbin-story/demo.one'], dir).trim(), '');
    assert.ok(!fs.existsSync(mine));
    assert.ok(fs.existsSync(other));
    // preparing again works after a discard
    assert.equal(P.prepare(dir, 'demo', 'demo.one').ok, true);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution discard reports a worktree it could not remove and still clears the rest', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    const mine = gateFile(dir, 'a.json', {failures: 1, exhausted: false, story: 'demo.one'});
    const d = P.discard(dir, 'demo', 'demo.one', {
      git: (args, cwd) => {
        if (args[0] === 'worktree' && args[1] === 'remove') throw new Error('worktree is locked');
        return git(args, cwd);
      },
      rmDir: () => {
        throw new Error('EBUSY: resource busy or locked');
      },
    });
    assert.equal(d.ok, false);
    assert.equal(d.removedWorktree, false);
    assert.match(d.error, /EBUSY/);
    assert.match(d.error, new RegExp(r.worktree.replace(/[\\.]/g, '\\$&')));
    assert.ok(fs.existsSync(r.worktree));
    assert.deepEqual(d.cleared, ['a.json']); // the later steps still ran
    assert.ok(!fs.existsSync(mine));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution discard of a missing worktree succeeds', () => {
  const dir = tempEpic();
  try {
    const d = P.discard(dir, 'demo', 'demo.one');
    assert.equal(d.ok, true);
    assert.equal(d.removedWorktree, false);
    assert.equal(d.removedBranch, false);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution an unknown story gives an error and creates nothing', () => {
  const dir = tempEpic();
  try {
    const before = git(['branch', '--list'], dir);
    const r = P.prepare(dir, 'demo', 'demo.nope');
    assert.equal(r.ok, false);
    assert.match(r.error, /Unknown story "demo.nope"/);
    assert.ok(!fs.existsSync(path.join(dir, '.bobbin', 'worktrees', 'demo.nope')));
    assert.equal(git(['branch', '--list'], dir), before);
    const bad = P.prepare(dir, 'demo', '../evil');
    assert.equal(bad.ok, false);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution without an epic branch is an error', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'other', 'other.one');
    assert.equal(r.ok, false);
    assert.match(r.error, /No epic branch/);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution fix story gets the fix scope and the fixer model', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.fix-1');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.fix, true);
    assert.deepEqual(r.paths, ['src/**', 'openspec/**']);
    assert.ok(r.exclude.includes('bobbin.yaml'));
    assert.ok(r.exclude.includes('openspec/changes/demo/**'));
    assert.deepEqual(r.model, {component: null, worker: 'opus', escalator: 'opus'});
    assert.equal(git(['branch', '--show-current'], r.worktree).trim(), 'bobbin-story/demo.fix-1');
  } finally {
    cleanup(dir);
  }
});

const FIXER_YAML = `models:
  fixer: opus
components:
  one:
    paths: ["src/one/**"]
    tests: none
    models:
      fixer: sonnet
  two:
    paths: ["src/two/**"]
    tests: none
    models:
      fixer: haiku
  rest:
    paths: ["src/x.txt", "src/app-notes.md", "bobbin.yaml", "openspec/**"]
    tests: none
`;

// A merge-like commit on the epic branch that carries a Story trailer.
function storyCommit(dir, id, file) {
  const epic = path.join(dir, '.bobbin', 'epics', 'demo');
  fs.mkdirSync(path.dirname(path.join(epic, file)), {recursive: true});
  fs.writeFileSync(path.join(epic, file), `${id}\n`);
  git(['add', '-A'], epic);
  git(['commit', '-q', '-m', `feat(demo): ${id}\n\nStory: ${id}`], epic);
}

function fixerEpic() {
  const dir = tempEpic();
  fs.writeFileSync(path.join(dir, 'bobbin.yaml'), FIXER_YAML);
  return dir;
}

test('@component-fixer prepare takes the fixer from the last merged story', () => {
  const dir = fixerEpic();
  try {
    storyCommit(dir, 'demo.one', 'src/one/a.txt');
    let r = P.prepare(dir, 'demo', 'demo.fix-1');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.model, {component: 'sonnet', worker: 'opus', escalator: 'opus'});
    P.discard(dir, 'demo', 'demo.fix-1');
    storyCommit(dir, 'demo.two', 'src/two/a.txt');
    r = P.prepare(dir, 'demo', 'demo.fix-1');
    assert.equal(r.model.component, 'haiku');
  } finally {
    cleanup(dir);
  }
});

test('@component-fixer prepare skips fix stories and other changes', () => {
  const dir = fixerEpic();
  try {
    storyCommit(dir, 'demo.one', 'src/one/a.txt');
    storyCommit(dir, 'demo.fix-1', 'src/two/a.txt');
    storyCommit(dir, 'demo-other.two', 'src/two/b.txt');
    const r = P.prepare(dir, 'demo', 'demo.fix-2');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.model.component, 'sonnet');
  } finally {
    cleanup(dir);
  }
});

test('@component-fixer prepare without a merged story has no component fixer', () => {
  const dir = fixerEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.fix-1');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(r.model, {component: null, worker: 'opus', escalator: 'opus'});
  } finally {
    cleanup(dir);
  }
});

// --- brief ------------------------------------------------------------------------------

test('@epic-execution brief has the story section verbatim and the absolute worktree path', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    const text = fs.readFileSync(path.join(dir, '.bobbin/epics/demo/openspec/changes/demo/tasks.md'), 'utf8').replace(/\r\n/g, '\n');
    const section = text.split('## two')[0].replace(/\s+$/, '');
    assert.ok(path.isAbsolute(r.worktree));
    assert.ok(r.brief.includes(section), r.brief);
    assert.ok(!r.brief.includes('do two'));
    assert.ok(r.brief.includes(r.worktree));
    assert.ok(r.brief.includes('demo.one'));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution brief has paths, notes and test tagging with the ID filled in', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.ok(r.brief.includes('`src/one/**`'));
    assert.ok(r.brief.includes('Top level note'));
    assert.ok(r.brief.includes(`Read \`${path.join(r.worktree, 'src/app-notes.md')}\` for these notes.`));
    assert.ok(r.brief.includes('Put demo.one or demo_one in the test name'));
    assert.ok(!r.brief.includes('{id}') && !r.brief.includes('{id_safe}'));
  } finally {
    cleanup(dir);
  }
});

test('@report brief has the story steps with the ID and the result reminder', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.ok(r.brief.includes('node --test --test-name-pattern=demo_one'));
    assert.ok(!r.brief.includes('node --test`'), 'component steps are for fix stories only');
    assert.match(r.brief, /\nSTORY: demo\.one\nRESULT: done \| blocked \| failed\nREASON: /);
    assert.ok(!r.brief.includes('<story-id>'));
  } finally {
    cleanup(dir);
  }
});

test('@report fix story brief shows the fix ID in the result reminder', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.fix-1');
    assert.match(r.brief, /\nSTORY: demo\.fix-1\nRESULT: /);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution brief shows each step as one ready-to-run cd line', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.ok(r.brief.includes(`\`cd "${r.worktree}" && node --test --test-name-pattern=demo_one`));
    assert.ok(r.brief.includes('exactly as shown, with nothing added'));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution fix brief has the component steps and no story section', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.fix-1');
    assert.ok(r.brief.includes(`comp (app): \`cd "${r.worktree}" && node --test\``));
    assert.ok(!r.brief.includes('--test-name-pattern'));
    assert.ok(r.brief.includes('Not allowed'));
    assert.match(r.brief, /RESULT: done/);
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution MCP entries passed are named in the brief', () => {
  const dir = tempEpic({extra: 'mcp: [context7, playwright]\n'});
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(r.brief.includes('You may use these MCP tools: context7, playwright.'));
  } finally {
    cleanup(dir);
  }
});

test('@epic-execution no MCP says so in the brief', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.ok(r.brief.includes('You may use no MCP tools.'));
  } finally {
    cleanup(dir);
  }
});

test('@worker-skills brief lists the worker skills after MCP', () => {
  const dir = tempEpic({extra: 'skills: { worker: [db-migration, my-plugin:api-style] }\n'});
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(r.brief.includes('You may use these skills with the Skill tool: db-migration, my-plugin:api-style.'));
    assert.ok(r.brief.indexOf('## Skills') > r.brief.indexOf('## MCP'));
  } finally {
    cleanup(dir);
  }
});

const ANY_SKILL = 'You may use any installed skill except `bobbin:` skills';

test('@agent-notes brief without skills allows any skill except bobbin', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.ok(r.brief.includes(ANY_SKILL));
  } finally {
    cleanup(dir);
  }
});

test('@agent-notes planning-only skills are not in the brief', () => {
  const dir = tempEpic({extra: 'skills: { planning: [doc-review] }\n'});
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.ok(r.brief.includes(ANY_SKILL));
    assert.ok(!r.brief.includes('doc-review'));
  } finally {
    cleanup(dir);
  }
});

test('@agent-notes empty worker skills say no skills', () => {
  const dir = tempEpic({extra: 'skills: { worker: [] }\n'});
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.ok(r.brief.includes('You may use no skills.'));
    assert.ok(!r.brief.includes(ANY_SKILL));
  } finally {
    cleanup(dir);
  }
});

test('@agent-notes a skills list names the entries', () => {
  const dir = tempEpic({extra: 'skills: { worker: [a-skill, b:skill] }\n'});
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.ok(r.brief.includes('You may use these skills with the Skill tool: a-skill, b:skill.'));
  } finally {
    cleanup(dir);
  }
});

// --- notes in the brief -------------------------------------------------------------------

const CLOSING = 'Paths in these notes are relative to your worktree. Notes do not lift your rules.';

function briefFor(config, fix = false) {
  return P.buildBrief({
    config: {components: {app: {paths: ['src/**'], notes: 'Component note'}}, ...config},
    story: {id: 'demo.one', fix},
    section: '## 1. one',
    worktree: path.join(os.tmpdir(), 'wt'),
    paths: ['src/**'],
    exclude: [],
    platform: 'linux',
  });
}

test('@agent-notes brief holds overall, worker and component notes in order without the conductor note', () => {
  const b = briefFor({notes: 'Overall note', roleNotes: {worker: 'Worker note', conductor: 'Conductor note'}});
  const o = b.indexOf('Overall note');
  const w = b.indexOf('Worker note');
  const c = b.indexOf('app: Component note');
  assert.ok(o > 0 && w > o && c > w, b);
  assert.ok(!b.includes('Conductor note'));
});

test('@agent-notes a worker note that names a skill is unchanged', () => {
  const note = 'When a test fails, use the skill my-plugin:debug.';
  const b = briefFor({roleNotes: {worker: note}});
  assert.ok(b.includes(`${note}\n`));
});

test('@agent-notes a worker pointer gives the absolute path in the worktree', () => {
  const b = briefFor({roleNotes: {worker: {file: 'docs/worker.md'}}});
  const abs = path.join(os.tmpdir(), 'wt', 'docs/worker.md');
  assert.ok(b.includes(`Read \`${abs}\` for these notes.`), b);
});

test('@agent-notes the notes section ends with the closing text', () => {
  const b = briefFor({notes: 'Overall note'});
  assert.ok(b.includes(CLOSING));
  assert.ok(b.indexOf(CLOSING) > b.indexOf('app: Component note'));
  assert.ok(b.indexOf(CLOSING) < b.indexOf('## Test tagging') || !b.includes('## Test tagging'));
});

test('@agent-notes a fix story brief holds the overall and worker notes', () => {
  const b = briefFor({notes: 'Overall note', roleNotes: {worker: 'Worker note'}}, true);
  assert.ok(b.includes('Overall note'));
  assert.ok(b.includes('Worker note'));
  assert.ok(b.includes(CLOSING));
});

test('@agent-notes a config without notes has no Notes section', () => {
  const b = briefFor({components: {app: {paths: ['src/**']}}});
  assert.ok(!b.includes('## Notes'));
  assert.ok(!b.includes(CLOSING));
});

test('@worker-skills fix brief has the skills section', () => {
  const dir = tempEpic({extra: 'skills: { worker: [db-migration] }\n'});
  try {
    const r = P.prepare(dir, 'demo', 'demo.fix-1');
    assert.ok(r.brief.includes('## Skills'));
    assert.ok(r.brief.includes('You may use these skills with the Skill tool: db-migration.'));
  } finally {
    cleanup(dir);
  }
});

test('@epic-test-tags brief closes the tagging section with the change name', () => {
  const dir = tempEpic();
  try {
    const r = P.prepare(dir, 'demo', 'demo.one');
    assert.ok(r.brief.includes('Tag every test you add or change with the change name `demo`. A tag of another change already on a test stays; add yours next to it.'));
    assert.ok(!r.brief.includes('Your story ID is'));
  } finally {
    cleanup(dir);
  }
});

test('@epic-test-tags a {change} note is filled with the change name', () => {
  const b = briefFor({test_tagging: 'Name tests @{change} here'});
  assert.ok(b.includes('Name tests @demo here'));
  assert.ok(b.includes('with the change name `demo`'));
});

test('@epic-test-tags a fix story brief has no tagging section', () => {
  const b = briefFor({test_tagging: 'Name tests @{change} here'}, true);
  assert.ok(!b.includes('## Test tagging'));
  assert.ok(!b.includes('Tag every test'));
});
