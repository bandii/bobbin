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

test('@drop-models-json.models an unknown model fails and the message lists the four names in order', () => {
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

test('unowned tracked file fails and is named', () => {
    const r = validateConfig(example(), opts({trackedFiles: [...TRACKED, 'tools/gen/main.go']}));
    assert.deepEqual(codes(r.errors), ['unowned-file']);
    assert.match(r.errors[0].message, /tools\/gen\/main\.go/);
});

test('unowned list is capped at 20 with a count', () => {
    const extra = Array.from({length: 25}, (_, i) => `tools/f${i}.txt`);
    const r = validateConfig(example(), opts({trackedFiles: [...TRACKED, ...extra]}));
    assert.match(r.errors[0].message, /^25 tracked file/);
    assert.match(r.errors[0].message, /and 5 more/);
    assert.doesNotMatch(r.errors[0].message, /f20\.txt/);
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

test('@gate-and-tier-rules.config tests left out fails and offers globs or none', () => {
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

test('@gate-and-tier-rules.config tests: [] fails like tests left out', () => {
    const r = validateConfig({components: {web: {paths: ['web/**'], tests: []}}}, opts({trackedFiles: null}));
    assert.deepEqual(codes(r.errors), ['missing-tests']);
});

test('@gate-and-tier-rules.config tests: none validates and is marked noTests', () => {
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

test('@gate-and-tier-rules.config tests with another string or a non-list fails', () => {
    const r = validateConfig({
        components: {
            a: {paths: ['a/**'], tests: 'test/**'},
            b: {paths: ['b/**'], tests: [1]}
        }
    }, opts({trackedFiles: null}));
    assert.deepEqual(codes(r.errors), ['bad-tests', 'bad-tests']);
});

test('@gate-and-tier-rules.config parallel.full_every_merges is an unknown setting', () => {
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

test('checkConfig: owned tracked files pass, a tracked file outside every component fails', (t) => {
    const yaml = 'notes: { file: docs/notes.md }\ncomponents:\n  app:\n    paths: ["src/**"]\n    tests: none\n  repo:\n    paths: ["*", "docs/**"]\n    tests: none\n';
    const repo = tempRepo({'bobbin.yaml': yaml, 'src/a.js': '', 'docs/notes.md': '', 'README.md': ''});
    t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
    // an untracked file outside every component does not count
    fs.mkdirSync(path.join(repo, 'tmp'));
    fs.writeFileSync(path.join(repo, 'tmp', 'scratch.txt'), '');
    assert.deepEqual(checkConfig(repo).errors, []);

    fs.mkdirSync(path.join(repo, 'tools'));
    fs.writeFileSync(path.join(repo, 'tools', 'gen.js'), '');
    git(repo, 'add', 'tools/gen.js');
    const r = checkConfig(repo);
    assert.deepEqual(codes(r.errors), ['unowned-file']);
    assert.match(r.errors[0].message, /tools\/gen\.js/);
});

// --- worker-mcp: the mcp setting ----------------------------------------------------------------

test('@worker-mcp.config server and tool entries validate and normalize', () => {
    const r = validateConfig(minimal({mcp: ['context7', 'github/get_file_contents']}), opts({trackedFiles: null}));
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.config.mcp, [{server: 'context7', tool: null}, {server: 'github', tool: 'get_file_contents'}]);
});

test('@worker-mcp.config no mcp setting gives an empty list', () => {
    const r = validateConfig(minimal(), opts({trackedFiles: null}));
    assert.equal(r.ok, true);
    assert.deepEqual(r.config.mcp, []);
});

test('@worker-mcp.config full tool name fails with the short form', () => {
    const r = validateConfig(minimal({mcp: ['mcp__github__get_issue']}), opts({trackedFiles: null}));
    assert.deepEqual(codes(r.errors), ['bad-mcp']);
    assert.match(r.errors[0].message, /github\/get_issue/);
});

test('@worker-mcp.config a value that is not a list fails and shows the list form', () => {
    const r = validateConfig(minimal({mcp: 'playwright'}), opts({trackedFiles: null}));
    assert.deepEqual(codes(r.errors), ['bad-mcp']);
    assert.match(r.errors[0].message, /list such as \[context7/);
});

test('@worker-mcp.config bad entries fail', () => {
    for (const bad of ['', '  ', 'a/b/c', '/tool', 'server/', 'bad name', 'a$b', 5, null]) {
        const r = validateConfig(minimal({mcp: [bad]}), opts({trackedFiles: null}));
        assert.deepEqual(codes(r.errors), ['bad-mcp'], JSON.stringify(bad));
    }
});

test('@worker-mcp.config a component-level mcp is a warning, not an unknown key', () => {
    const data = {components: {app: {paths: ['**'], tests: 'none', mcp: ['context7']}}};
    const r = validateConfig(data, opts({trackedFiles: null}));
    assert.equal(r.ok, true);
    assert.deepEqual(codes(r.warnings), ['component-mcp']);
    assert.match(r.warnings[0].message, /top-level/);
    assert.deepEqual(r.config.mcp, []);
});

test('@worker-mcp.config the mcp examples in design.md and quick-start.md validate', () => {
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

test('@worker-skills.config skills map is valid and lands in config.skills', () => {
    const skills = {
        worker: ['db-migration', 'my-plugin:api-style', 'apps/web:deploy'],
        planning: ['compound-engineering:ce-doc-review'],
    };
    const r = withSkills(skills);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.config.skills, skills);
});

test('@agent-notes.config no skills gives null lists', () => {
    const r = validateConfig(minimal(), opts({trackedFiles: null}));
    assert.deepEqual(r.config.skills, {worker: null, planning: null});
    assert.equal(withSkills({planning: ['a']}).config.skills.worker, null);
    assert.deepEqual(withSkills({worker: []}).config.skills.worker, []);
});

test('@agent-notes.config worker without a value fails with a hint', () => {
    const r = withSkills({worker: null});
    assert.deepEqual(codes(r.errors), ['bad-skills']);
    assert.ok(r.errors[0].message.includes('[]'));
});

const withNotes = (notes, extra = {}, o = {}) => validateConfig(minimal({notes, ...extra}), opts({trackedFiles: null, ...o}));

test('@agent-notes.config three roles land in notes and roleNotes', () => {
    const r = withNotes({overall: 'all', worker: 'w', conductor: {file: 'docs/c.md'}});
    assert.deepEqual(r.errors, []);
    assert.equal(r.config.notes, 'all');
    assert.deepEqual(r.config.roleNotes, {worker: 'w', conductor: {file: 'docs/c.md'}});
    const p = withNotes({worker: {file: 'docs/w.md'}});
    assert.deepEqual(p.config.roleNotes.worker, {file: 'docs/w.md'});
});

test('@agent-notes.config plain text and pointer leave role notes unset', () => {
    for (const notes of ['plain', {file: 'docs/n.md'}]) {
        const r = withNotes(notes);
        assert.deepEqual(r.errors, []);
        assert.deepEqual(r.config.notes, notes);
        assert.equal(r.config.roleNotes.worker, undefined);
        assert.equal(r.config.roleNotes.conductor, undefined);
    }
});

test('@agent-notes.config missing conductor file names the role', () => {
    const r = withNotes({conductor: {file: 'nope.md'}}, {}, {fileExists: () => false});
    assert.deepEqual(codes(r.errors), ['missing-notes-file']);
    assert.equal(r.errors[0].where, 'notes.conductor');
});

test('@agent-notes.config unknown role fails and names the roles', () => {
    const r = withNotes({planner: 'x'});
    assert.deepEqual(codes(r.errors), ['bad-notes']);
    for (const role of ['overall', 'worker', 'conductor']) assert.ok(r.errors[0].message.includes(role));
});

test('@agent-notes.config file with a role, empty map and bad role fail', () => {
    for (const notes of [{file: 'a.md', worker: 'x'}, {}, {worker: 5}]) {
        assert.deepEqual(codes(withNotes(notes).errors), ['bad-notes']);
    }
});

test('@agent-notes.config roles in a component fail with a top level hint', () => {
    const data = {components: {app: {paths: ['**'], tests: 'none', notes: {worker: 'x'}}}};
    const r = validateConfig(data, opts({trackedFiles: null}));
    assert.deepEqual(codes(r.errors), ['bad-notes']);
    assert.ok(r.errors[0].message.includes('top level'));
});

test('@agent-notes.config a null role counts as not set', () => {
    const r = withNotes({worker: null});
    assert.deepEqual(r.errors, []);
    assert.equal(r.config.roleNotes.worker, undefined);
});

test('@worker-skills.config skills as a plain list fails with a hint', () => {
    const r = withSkills(['db-migration']);
    assert.deepEqual(codes(r.errors), ['bad-skills']);
    assert.match(r.errors[0].message, /worker:/);
});

test('@worker-skills.config unknown skills key fails and names worker and planning', () => {
    const r = withSkills({conductor: ['a']});
    assert.deepEqual(codes(r.errors), ['bad-skills']);
    assert.match(r.errors[0].message, /worker/);
    assert.match(r.errors[0].message, /planning/);
});

test('@worker-skills.config bad skills lists and entries fail', () => {
    for (const skills of [{worker: 'db-migration'}, {worker: ['']}, {worker: ['a b']}]) {
        assert.deepEqual(codes(withSkills(skills).errors), ['bad-skills']);
    }
});

test('@worker-skills.config a leading slash fails and the hint drops it', () => {
    const r = withSkills({worker: ['/db-migration']});
    assert.deepEqual(codes(r.errors), ['bad-skills']);
    assert.match(r.errors[0].message, /write "db-migration"/);
});

test('@worker-skills.config Bobbin skills fail in both lists', () => {
    for (const skills of [{worker: ['bobbin:conductor']}, {planning: ['bobbin:run']}]) {
        const r = withSkills(skills);
        assert.deepEqual(codes(r.errors), ['bad-skills']);
        assert.match(r.errors[0].message, /Bobbin skill/);
    }
});

test('@worker-skills.config a component with skills gives component-skills', () => {
    const data = {components: {app: {paths: ['**'], tests: 'none', skills: {worker: ['a']}}}};
    const r = validateConfig(data, opts({trackedFiles: null}));
    assert.deepEqual(r.errors, []);
    assert.ok(codes(r.warnings).includes('component-skills'));
});
