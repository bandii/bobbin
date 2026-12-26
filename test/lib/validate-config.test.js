'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');
const {parseConfig} = require('../../plugin/lib/config.js');
const {validateConfig, checkConfig} = require('../../plugin/lib/validate-config.js');

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'config', 'bobbin.yaml');
const example = () => parseConfig(fs.readFileSync(FIXTURE, 'utf8')).data;
const TRACKED = [
  'README.md', '.gitignore', '.github/workflows/ci.yml', 'docs/agents.md',
  'src/Core/Order.cs', 'test/Core/OrderTests.cs', 'src/Api/Program.cs', 'test/Api/ApiTests.cs',
  'web/src/orders/page.ts', 'web/src/orders/page.test.ts',
];
const opts = (extra = {}) => ({trackedFiles: TRACKED, fileExists: () => true, ...extra});
const codes = (list) => list.map((p) => p.code);
const minimal = (extra = {}) => ({components: {app: {paths: ['**'], tests: 'none'}}, ...extra});

// --- 2.1 the example and defaults -----------------------------------------------------------

test('the design.md example validates with no errors', () => {
  const r = validateConfig(example(), opts());
  assert.deepEqual(r.errors, []);
  assert.equal(r.ok, true);
  // core starts on opus and escalates to opus: allowed, but warned about
  assert.deepEqual(codes(r.warnings), ['weak-escalator']);
  assert.match(r.warnings[0].message, /Component "core"/);
});

test('@drop-models-json an unknown model fails and the message lists the four names in order', () => {
  const r = validateConfig(minimal({models: {worker: 'gpt-4'}}), opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['unknown-model']);
  assert.match(r.errors[0].message, /known: haiku, sonnet, opus, fable\)/);
});

test('defaults apply when retries, models and parallel are absent', () => {
  const r = validateConfig(minimal(), opts({trackedFiles: null}));
  assert.equal(r.ok, true);
  assert.deepEqual(r.config.parallel, {max_workers: 3});
  assert.deepEqual(r.config.retries, {worker: 2, escalator: 1, max_failed_verifications: 3});
  assert.deepEqual(r.config.models, {worker: 'sonnet', escalator: 'opus', fixer: 'opus'});
});

test('a partial limits map keeps the other defaults', () => {
  const r = validateConfig(minimal({parallel: {max_workers: 1}}), opts({trackedFiles: null}));
  assert.deepEqual(r.config.parallel, {max_workers: 1});
});

test('a non-map config is rejected', () => {
  assert.deepEqual(codes(validateConfig(['a'], opts()).errors), ['not-a-map']);
});

// --- 2.2 components ---------------------------------------------------------------------------

test('@ownership-check-scope unowned tracked file warns and is named', () => {
  const r = validateConfig(example(), opts({trackedFiles: [...TRACKED, 'tools/gen/main.go']}));
  assert.equal(r.ok, true);
  assert.deepEqual(r.errors, []);
  const w = r.warnings.filter((x) => x.code === 'unowned-file');
  assert.equal(w.length, 1);
  assert.match(w[0].message, /tools\/gen\/main\.go/);
  assert.match(w[0].message, /stories cannot change them/);
});

test('@ownership-check-scope unowned list is capped at 20 with a count', () => {
  const extra = Array.from({length: 25}, (_, i) => `tools/f${i}.txt`);
  const r = validateConfig(example(), opts({trackedFiles: [...TRACKED, ...extra]}));
  assert.deepEqual(r.errors, []);
  const msg = r.warnings.find((x) => x.code === 'unowned-file').message;
  assert.match(msg, /^25 tracked file/);
  assert.match(msg, /and 5 more/);
  assert.doesNotMatch(msg, /f20\.txt/);
});

test('trackedFiles null skips the ownership check', () => {
  const r = validateConfig(example(), opts({trackedFiles: null}));
  assert.equal(r.ok, true);
});

test('unknown dependency names the component and the name', () => {
  const data = example();
  data.components.api.depends_on = ['core', 'domain'];
  const r = validateConfig(data, opts());
  assert.deepEqual(codes(r.errors), ['unknown-dependency']);
  assert.match(r.errors[0].message, /"api".*"domain"/);
});

test('dependency cycle lists the components', () => {
  const data = example();
  data.components.core.depends_on = ['api'];
  const r = validateConfig(data, opts());
  assert.deepEqual(codes(r.errors), ['dependency-cycle']);
  assert.match(r.errors[0].message, /core -> api -> core/);
});

test('paths are required, relative and use /', () => {
  const r = validateConfig({
    components: {
      a: {tests: ['x/**']},
      b: {paths: ['src\\B\\**'], tests: 'none'},
      c: {paths: ['/abs/**', 'C:/x/**', '../up/**', 'src/{a,b}/**'], tests: 'none'},
    },
  }, opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['component-paths', 'bad-path', 'bad-path', 'bad-path', 'bad-path', 'bad-path']);
  assert.match(r.errors[1].message, /uses "\\"/);
  assert.match(r.errors[5].message, /unsupported pattern/);
});

test('missing components fails', () => {
  assert.deepEqual(codes(validateConfig({}, opts()).errors), ['no-components']);
});

test('unknown keys are warnings, not errors', () => {
  const r = validateConfig({...minimal(), paralel: {max_workers: 1}}, opts({trackedFiles: null}));
  assert.equal(r.ok, true);
  assert.deepEqual(codes(r.warnings), ['unknown-key']);
  assert.match(r.warnings[0].message, /paralel/);
});

// --- tests are required (gate-and-tier-rules) --------------------------------------------------

test('@gate-and-tier-rules tests left out fails and offers globs or none', () => {
  const r = validateConfig({
    components: {
      web: {
        paths: ['web/**'],
        story: [{name: 't', cmd: ['t', '@{id}']}]
      }
    }
  }, opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['missing-tests']);
  assert.match(r.errors[0].message, /Component "web" needs "tests"/);
  assert.match(r.errors[0].message, /"none"/);
});

test('@gate-and-tier-rules tests: [] fails like tests left out', () => {
  const r = validateConfig({components: {web: {paths: ['web/**'], tests: []}}}, opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['missing-tests']);
});

test('@gate-and-tier-rules tests: none validates and is marked noTests', () => {
  const r = validateConfig({
    components: {
      docs: {paths: ['docs/**'], tests: 'none'},
      app: {paths: ['src/**'], tests: ['test/**']}
    }
  }, opts({trackedFiles: null}));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.config.components.docs.tests, []);
  assert.equal(r.config.components.docs.noTests, true);
  assert.deepEqual(r.config.components.app.tests, ['test/**']);
  assert.equal(r.config.components.app.noTests, false);
});

test('@gate-and-tier-rules tests with another string or a non-list fails', () => {
  const r = validateConfig({
    components: {
      a: {paths: ['a/**'], tests: 'test/**'},
      b: {paths: ['b/**'], tests: [1]}
    }
  }, opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['bad-tests', 'bad-tests']);
});

test('@gate-and-tier-rules parallel.full_every_merges is an unknown setting', () => {
  const r = validateConfig(minimal({parallel: {max_workers: 2, full_every_merges: 5}}), opts({trackedFiles: null}));
  assert.equal(r.ok, true);
  assert.deepEqual(codes(r.warnings), ['unknown-key']);
  assert.match(r.warnings[0].message, /parallel\.full_every_merges/);
  assert.deepEqual(r.config.parallel, {max_workers: 2});
});

// --- 2.3 steps ------------------------------------------------------------------------------

test('a shell string cmd is rejected', () => {
  const data = minimal({full: [{name: 'all', cmd: 'npm test'}]});
  const r = validateConfig(data, opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['shell-string']);
  assert.match(r.errors[0].message, /must be an argument array/);
});

test('windows and macos overrides follow the same rule', () => {
  const data = minimal({full: [{name: 'all', cmd: ['npm', 'test'], windows: 'npm.cmd test', macos: []}]});
  assert.deepEqual(codes(validateConfig(data, opts({trackedFiles: null})).errors), ['shell-string', 'bad-cmd']);
});

test('unknown placeholder is named; {id} and {id_safe} are accepted', () => {
  const data = minimal();
  data.components.app.story = [
    {name: 'ok', cmd: ['pytest', '-k', '{id_safe}', '--tag', '@{id}']},
    {name: 'bad', cmd: ['run', '{story}']},
  ];
  const r = validateConfig(data, opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['unknown-placeholder']);
  assert.match(r.errors[0].message, /\{story\}/);
});

test('@epic-test-tags {change} and {change_safe} are accepted; {story} names all four placeholders', () => {
  const data = minimal();
  data.components.app.story = [
    {name: 'ok', cmd: ['pytest', '-m', '{change_safe}', '--tag', '@{change}', '-k', '{id_safe}', '{id}']},
    {name: 'bad', cmd: ['run', '{story}']},
  ];
  const r = validateConfig(data, opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['unknown-placeholder']);
  assert.match(r.errors[0].message, /\{story\}/);
  for (const p of ['{id}', '{id_safe}', '{change}', '{change_safe}']) assert.ok(r.errors[0].message.includes(p), p);
});

test('{id} outside story steps is a warning', () => {
  const data = minimal({full: [{name: 'all', cmd: ['t', '{id}']}]});
  const r = validateConfig(data, opts({trackedFiles: null}));
  assert.equal(r.ok, true);
  assert.deepEqual(codes(r.warnings), ['id-outside-story']);
});

test('timeout defaults to 10 and must be positive; name is required', () => {
  const data = minimal({full: [{name: 'a', cmd: ['x']}, {name: 'b', cmd: ['x'], timeout_minutes: 30}]});
  const r = validateConfig(data, opts({trackedFiles: null}));
  assert.deepEqual(r.config.full.map((s) => s.timeout_minutes), [10, 30]);
  const bad = minimal({full: [{cmd: ['x'], timeout_minutes: 0}]});
  assert.deepEqual(codes(validateConfig(bad, opts({trackedFiles: null})).errors), ['step-name', 'bad-timeout']);
});

// --- 2.4 limits and models -------------------------------------------------------------------

test('max_workers zero or negative fails', () => {
  for (const v of [0, -1, 1.5, '3']) {
    const r = validateConfig(minimal({parallel: {max_workers: v}}), opts({trackedFiles: null}));
    assert.deepEqual(codes(r.errors), ['bad-limit'], String(v));
  }
});

test('retries.escalator may be zero; retries.worker may not', () => {
  assert.equal(validateConfig(minimal({retries: {escalator: 0}}), opts({trackedFiles: null})).ok, true);
  assert.deepEqual(codes(validateConfig(minimal({retries: {worker: 0}}), opts({trackedFiles: null})).errors), ['bad-limit']);
});

test('unknown alias names the component and the value', () => {
  const data = example();
  data.components.web.models = {worker: 'gpt-4'};
  const r = validateConfig(data, opts());
  assert.deepEqual(codes(r.errors), ['unknown-model']);
  assert.match(r.errors[0].message, /components\.web\.models\.worker: "gpt-4"/);
});

test('unknown model role is an error', () => {
  const r = validateConfig(minimal({models: {reviewer: 'opus'}}), opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['unknown-model-role']);
});

test('complex component starts on opus, others on sonnet', () => {
  const r = validateConfig(example(), opts());
  assert.equal(r.config.components.core.models.worker, 'opus');
  assert.equal(r.config.components.api.models.worker, 'sonnet');
  assert.equal(r.config.components.web.models.worker, 'sonnet');
});

test('partial override keeps the top-level escalator', () => {
  const data = minimal();
  data.components.docs = {paths: ['docs/**'], models: {worker: 'haiku'}};
  const r = validateConfig(data, opts({trackedFiles: null}));
  assert.deepEqual(r.config.components.docs.models, {worker: 'haiku', escalator: 'opus', fixer: 'opus'});
  assert.deepEqual(r.warnings, []);
});

test('escalator not stronger than worker warns', () => {
  const r = validateConfig(minimal({models: {worker: 'opus', escalator: 'sonnet'}}), opts({trackedFiles: null}));
  assert.equal(r.ok, true);
  assert.deepEqual(codes(r.warnings), ['weak-escalator']);
  assert.match(r.warnings[0].message, /only retries with the same or a weaker model/);
});

const withFixer = (top, own) => {
  const data = minimal(top === undefined ? {} : {models: {fixer: top}});
  data.components.app.models = own === undefined ? {worker: 'haiku'} : {fixer: own};
  return data;
};

test('@component-fixer ownFixer holds only the component\'s own value', () => {
  const data = minimal({models: {fixer: 'sonnet'}});
  data.components.a = {paths: ['a/**'], tests: 'none', models: {fixer: 'haiku'}};
  data.components.b = {paths: ['b/**'], tests: 'none', models: {worker: 'haiku'}};
  const r = validateConfig(data, opts({trackedFiles: null}));
  assert.equal(r.config.components.a.ownFixer, 'haiku');
  assert.equal(r.config.components.b.ownFixer, null);
  assert.equal(r.config.components.app.ownFixer, null);
  assert.equal(r.config.components.b.models.fixer, 'sonnet');
});

test('@component-fixer a component fixer without a top-level fixer fails', () => {
  const r = validateConfig(withFixer(undefined, 'haiku'), opts({trackedFiles: null}));
  assert.equal(r.ok, false);
  assert.deepEqual(codes(r.errors), ['missing-fixer']);
  assert.match(r.errors[0].message, /app/);
  assert.match(r.errors[0].message, /models\.fixer/);
});

test('@component-fixer no component fixer keeps the default', () => {
  const r = validateConfig(withFixer(undefined, undefined), opts({trackedFiles: null}));
  assert.equal(r.ok, true);
  assert.equal(r.config.components.app.models.fixer, 'opus');
});

test('@component-fixer a wrong top-level fixer gives only unknown-model', () => {
  const r = validateConfig(withFixer('nope', 'haiku'), opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['unknown-model']);
});

test('@component-fixer the same fixer on both levels warns and names the component', () => {
  const r = validateConfig(withFixer('sonnet', 'sonnet'), opts({trackedFiles: null}));
  assert.equal(r.ok, true);
  assert.deepEqual(codes(r.warnings), ['same-fixer']);
  assert.equal(
    r.warnings[0].message,
    'Component "app": fixer "sonnet" is the same as the top-level fixer. The component\'s attempt is a duplicate, and the same model can repeat the same failed fix. Remove it or choose another model.',
  );
});

test('@component-fixer an inherited or different fixer gives no warning', () => {
  assert.deepEqual(validateConfig(withFixer('sonnet', undefined), opts({trackedFiles: null})).warnings, []);
  assert.deepEqual(validateConfig(withFixer('sonnet', 'haiku'), opts({trackedFiles: null})).warnings, []);
});

// --- host-owned opencode blocks (@opencode-model-overrides) ------------------------------------

test('@opencode-model-overrides a valid host block is accepted and never parsed', () => {
  const data = minimal({
    models: {worker: 'sonnet'},
    opencode: {models: {sonnet: 'anthropic/claude-sonnet-5-5#high'}},
  });
  const r = validateConfig(data, opts({trackedFiles: null}));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.config.models, {worker: 'sonnet', escalator: 'opus', fixer: 'opus'});
  assert.deepEqual(r.config.components.app.models, r.config.models);
  assert.ok(!('opencode' in r.config), 'the config has no opencode output');
});

test('@opencode-model-overrides a malformed host block changes neither validation nor model roles', () => {
  for (const block of [{models: {opus: 'opus', 'gpt-4': 'openai/gpt-4'}, agent: 'x'}, 'x', ['models'], 5]) {
    const r = validateConfig(minimal({models: {worker: 'haiku'}, opencode: block}), opts({trackedFiles: null}));
    assert.equal(r.ok, true, JSON.stringify(block));
    assert.deepEqual(r.errors, [], JSON.stringify(block));
    assert.deepEqual(r.warnings, [], JSON.stringify(block));
    assert.deepEqual(r.config.models, {worker: 'haiku', escalator: 'opus', fixer: 'opus'}, JSON.stringify(block));
    assert.deepEqual(r.config.components.app.models, r.config.models, JSON.stringify(block));
    assert.ok(!('opencode' in r.config), JSON.stringify(block));
  }
});

test('@opencode-model-overrides no host block keeps the Claude defaults', () => {
  const r = validateConfig(minimal(), opts({trackedFiles: null}));
  assert.equal(r.ok, true);
  assert.deepEqual(r.config.models, {worker: 'sonnet', escalator: 'opus', fixer: 'opus'});
  assert.ok(!('opencode' in r.config));
});

test('@opencode-model-overrides the example host block is ignored', () => {
  const r = validateConfig(example(), opts());
  assert.deepEqual(r.errors, []);
  // Only the weak escalator of the example warns; its opencode block adds nothing.
  assert.deepEqual(codes(r.warnings), ['weak-escalator']);
  assert.ok(!('opencode' in r.config));
});

test('@opencode-model-overrides a component opencode block is ignored without a warning', () => {
  const data = minimal();
  data.components.app.opencode = {models: {sonnet: 'a/b'}};
  const r = validateConfig(data, opts({trackedFiles: null}));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.ok(!('opencode' in r.config.components.app));
});

test('@add-opencode-support a full reference is still not a role alias', () => {
  const r = validateConfig(minimal({models: {worker: 'openai/gpt-4'}}), opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['unknown-model']);
});

// --- the compaction switch ---------------------------------------------------------------------

test('@compact-between-steps compact defaults to true', () => {
  const r = validateConfig(minimal(), opts({trackedFiles: null}));
  assert.equal(r.config.compact, true);
  for (const compact of [true, false]) {
    const given = validateConfig(minimal({compact}), opts({trackedFiles: null}));
    assert.deepEqual(given.errors, []);
    assert.deepEqual(given.warnings, []);
    assert.equal(given.config.compact, compact);
  }
});

test('@compact-between-steps compact must be true or false', () => {
  for (const compact of ['sometimes', 'false', 0, 1, null, [], {}]) {
    const r = validateConfig(minimal({compact}), opts({trackedFiles: null}));
    assert.deepEqual(codes(r.errors), ['bad-compact'], JSON.stringify(compact));
    assert.match(r.errors[0].message, /compact must be true or false/);
    assert.equal(r.errors[0].where, 'compact');
  }
});

// --- 2.5 notes and checkConfig ---------------------------------------------------------------

test('notes pointer to a missing file fails and names the file', () => {
  const r = validateConfig(example(), opts({fileExists: (f) => f !== 'docs/agents.md'}));
  assert.deepEqual(codes(r.errors), ['missing-notes-file']);
  assert.match(r.errors[0].message, /docs\/agents\.md/);
});

test('inline notes text is kept unchanged; other shapes fail', () => {
  const text = 'Line one.\n  Line two: keep "quotes".\n';
  const r = validateConfig(minimal({notes: text}), opts({trackedFiles: null}));
  assert.equal(r.config.notes, text);
  const bad = minimal({test_tagging: {path: 'x.md'}});
  assert.deepEqual(codes(validateConfig(bad, opts({trackedFiles: null})).errors), ['bad-notes']);
});

function git(cwd, ...args) {
  const r = spawnSync('git', args, {cwd, encoding: 'utf8'});
  assert.equal(r.status, 0, r.stderr);
}

function tempRepo(files) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-config-'));
  git(repo, 'init', '-q');
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repo, rel)), {recursive: true});
    fs.writeFileSync(path.join(repo, rel), text);
  }
  git(repo, 'add', '-A');
  return repo;
}

test('checkConfig: missing bobbin.yaml says to run /bobbin:setup', (t) => {
  const repo = tempRepo({'a.txt': 'x'});
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  const r = checkConfig(repo);
  assert.deepEqual(codes(r.errors), ['config-missing']);
  assert.match(r.errors[0].message, /run \/bobbin:setup/);
});

test('checkConfig: YAML syntax error reports its line', (t) => {
  const repo = tempRepo({'bobbin.yaml': 'components:\n  app:\n    paths: [a, b\n'});
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  const r = checkConfig(repo);
  assert.deepEqual(codes(r.errors), ['config-invalid']);
  assert.match(r.errors[0].message, /^bobbin\.yaml line \d+: /);
});

test('@ownership-check-scope checkConfig without ownership gives no unowned warning', (t) => {
  const yaml = 'components:\n  app:\n    paths: ["src/**"]\n    tests: none\n';
  const repo = tempRepo({'bobbin.yaml': yaml, 'src/a.js': '', 'README.md': ''});
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  const r = checkConfig(repo);
  assert.equal(r.ok, true);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
});

test('@ownership-check-scope checkConfig with ownership warns about the unowned file', (t) => {
  const yaml = 'components:\n  app:\n    paths: ["src/**"]\n    tests: none\n';
  const repo = tempRepo({'bobbin.yaml': yaml, 'src/a.js': '', 'README.md': ''});
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  const r = checkConfig(repo, {ownership: true});
  assert.equal(r.ok, true);
  assert.deepEqual(codes(r.warnings), ['unowned-file']);
  assert.match(r.warnings[0].message, /README\.md/);
});

// --- worker-mcp: the mcp setting ----------------------------------------------------------------

test('@worker-mcp server and tool entries validate and normalize', () => {
  const r = validateConfig(minimal({mcp: ['context7', 'github/get_file_contents']}), opts({trackedFiles: null}));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.config.mcp, [{server: 'context7', tool: null}, {server: 'github', tool: 'get_file_contents'}]);
});

test('@worker-mcp no mcp setting gives an empty list', () => {
  const r = validateConfig(minimal(), opts({trackedFiles: null}));
  assert.equal(r.ok, true);
  assert.deepEqual(r.config.mcp, []);
});

test('@worker-mcp full tool name fails with the short form', () => {
  const r = validateConfig(minimal({mcp: ['mcp__github__get_issue']}), opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['bad-mcp']);
  assert.match(r.errors[0].message, /github\/get_issue/);
});

test('@worker-mcp a value that is not a list fails and shows the list form', () => {
  const r = validateConfig(minimal({mcp: 'playwright'}), opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['bad-mcp']);
  assert.match(r.errors[0].message, /list such as \[context7/);
});

test('@worker-mcp bad entries fail', () => {
  for (const bad of ['', '  ', 'a/b/c', '/tool', 'server/', 'bad name', 'a$b', 5, null]) {
    const r = validateConfig(minimal({mcp: [bad]}), opts({trackedFiles: null}));
    assert.deepEqual(codes(r.errors), ['bad-mcp'], JSON.stringify(bad));
  }
});

test('@worker-mcp a component-level mcp is a warning, not an unknown key', () => {
  const data = {components: {app: {paths: ['**'], tests: 'none', mcp: ['context7']}}};
  const r = validateConfig(data, opts({trackedFiles: null}));
  assert.equal(r.ok, true);
  assert.deepEqual(codes(r.warnings), ['component-mcp']);
  assert.match(r.warnings[0].message, /top-level/);
  assert.deepEqual(r.config.mcp, []);
});

test('@worker-mcp the mcp examples in design.md and quick-start.md validate', () => {
  const docs = [
    'mcp: [context7, github/get_file_contents]\ncomponents:\n  app: { paths: ["**"], tests: none }\n',
    'mcp:\n  - plugin_playwright_playwright\n  - github/get_file_contents\ncomponents:\n  app: { paths: ["**"], tests: none }\n',
  ];
  for (const text of docs) {
    const r = validateConfig(parseConfig(text).data, opts({trackedFiles: null}));
    assert.deepEqual(r.errors, []);
  }
});

const withSkills = (skills) => validateConfig(minimal({skills}), opts({trackedFiles: null}));

test('@worker-skills skills map is valid and lands in config.skills', () => {
  const skills = {
    worker: ['db-migration', 'my-plugin:api-style', 'apps/web:deploy'],
    planning: ['compound-engineering:ce-doc-review'],
  };
  const r = withSkills(skills);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.config.skills, skills);
});

test('@agent-notes no skills gives null lists', () => {
  const r = validateConfig(minimal(), opts({trackedFiles: null}));
  assert.deepEqual(r.config.skills, {worker: null, planning: null});
  assert.equal(withSkills({planning: ['a']}).config.skills.worker, null);
  assert.deepEqual(withSkills({worker: []}).config.skills.worker, []);
});

test('@agent-notes worker without a value fails with a hint', () => {
  const r = withSkills({worker: null});
  assert.deepEqual(codes(r.errors), ['bad-skills']);
  assert.ok(r.errors[0].message.includes('[]'));
});

const withNotes = (notes, extra = {}, o = {}) => validateConfig(minimal({notes, ...extra}), opts({trackedFiles: null, ...o}));

test('@agent-notes three roles land in notes and roleNotes', () => {
  const r = withNotes({overall: 'all', worker: 'w', conductor: {file: 'docs/c.md'}});
  assert.deepEqual(r.errors, []);
  assert.equal(r.config.notes, 'all');
  assert.deepEqual(r.config.roleNotes, {worker: 'w', conductor: {file: 'docs/c.md'}});
  const p = withNotes({worker: {file: 'docs/w.md'}});
  assert.deepEqual(p.config.roleNotes.worker, {file: 'docs/w.md'});
});

test('@agent-notes plain text and pointer leave role notes unset', () => {
  for (const notes of ['plain', {file: 'docs/n.md'}]) {
    const r = withNotes(notes);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.config.notes, notes);
    assert.equal(r.config.roleNotes.worker, undefined);
    assert.equal(r.config.roleNotes.conductor, undefined);
  }
});

test('@agent-notes missing conductor file names the role', () => {
  const r = withNotes({conductor: {file: 'nope.md'}}, {}, {fileExists: () => false});
  assert.deepEqual(codes(r.errors), ['missing-notes-file']);
  assert.equal(r.errors[0].where, 'notes.conductor');
});

test('@agent-notes unknown role fails and names the roles', () => {
  const r = withNotes({planner: 'x'});
  assert.deepEqual(codes(r.errors), ['bad-notes']);
  for (const role of ['overall', 'worker', 'conductor']) assert.ok(r.errors[0].message.includes(role));
});

test('@agent-notes file with a role, empty map and bad role fail', () => {
  for (const notes of [{file: 'a.md', worker: 'x'}, {}, {worker: 5}]) {
    assert.deepEqual(codes(withNotes(notes).errors), ['bad-notes']);
  }
});

test('@agent-notes roles in a component fail with a top level hint', () => {
  const data = {components: {app: {paths: ['**'], tests: 'none', notes: {worker: 'x'}}}};
  const r = validateConfig(data, opts({trackedFiles: null}));
  assert.deepEqual(codes(r.errors), ['bad-notes']);
  assert.ok(r.errors[0].message.includes('top level'));
});

test('@agent-notes a null role counts as not set', () => {
  const r = withNotes({worker: null});
  assert.deepEqual(r.errors, []);
  assert.equal(r.config.roleNotes.worker, undefined);
});

test('@worker-skills skills as a plain list fails with a hint', () => {
  const r = withSkills(['db-migration']);
  assert.deepEqual(codes(r.errors), ['bad-skills']);
  assert.match(r.errors[0].message, /worker:/);
});

test('@worker-skills unknown skills key fails and names worker and planning', () => {
  const r = withSkills({conductor: ['a']});
  assert.deepEqual(codes(r.errors), ['bad-skills']);
  assert.match(r.errors[0].message, /worker/);
  assert.match(r.errors[0].message, /planning/);
});

test('@worker-skills bad skills lists and entries fail', () => {
  for (const skills of [{worker: 'db-migration'}, {worker: ['']}, {worker: ['a b']}]) {
    assert.deepEqual(codes(withSkills(skills).errors), ['bad-skills']);
  }
});

test('@worker-skills a leading slash fails and the hint drops it', () => {
  const r = withSkills({worker: ['/db-migration']});
  assert.deepEqual(codes(r.errors), ['bad-skills']);
  assert.match(r.errors[0].message, /write "db-migration"/);
});

test('@worker-skills Bobbin skills fail in both lists', () => {
  for (const skills of [{worker: ['bobbin:conductor']}, {planning: ['bobbin:run']}]) {
    const r = withSkills(skills);
    assert.deepEqual(codes(r.errors), ['bad-skills']);
    assert.match(r.errors[0].message, /Bobbin skill/);
  }
});

test('@worker-skills a component with skills gives component-skills', () => {
  const data = {components: {app: {paths: ['**'], tests: 'none', skills: {worker: ['a']}}}};
  const r = validateConfig(data, opts({trackedFiles: null}));
  assert.deepEqual(r.errors, []);
  assert.ok(codes(r.warnings).includes('component-skills'));
});
