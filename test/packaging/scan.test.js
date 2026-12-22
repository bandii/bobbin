'use strict';
// plugin/scripts/scan.js, spawned in temporary git repos.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync, execFileSync} = require('child_process');

const SCRIPT = path.join(__dirname, '..', '..', 'plugin', 'scripts', 'scan.js');

function makeRepo(files) {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-scan-')));
    execFileSync('git', ['init', '-q'], {cwd: dir});
    for (const [rel, text] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(dir, rel)), {recursive: true});
        fs.writeFileSync(path.join(dir, rel), text);
    }
    return dir;
}

function git(dir, ...args) {
    return execFileSync('git', args, {cwd: dir, encoding: 'utf8'});
}

function scan(dir, args, input) {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], {cwd: dir, encoding: 'utf8', input});
    const lines = r.stdout.split('\n').filter(Boolean);
    assert.equal(lines.length, 1, `one JSON line expected, got: ${r.stdout} ${r.stderr}`);
    return {code: r.status, json: JSON.parse(lines[0])};
}

const PKG = JSON.stringify({name: 'demo', scripts: {test: 'node --test test/'}});

test('@scan.script Detection changes nothing and finds an untracked new project', () => {
    const dir = makeRepo({'README.md': 'hi\n', 'app/package.json': PKG, 'app/test/a.test.js': 'x\n'});
    git(dir, 'add', 'README.md');
    const before = git(dir, 'status', '--porcelain');
    const {code, json} = scan(dir, ['detect']);
    assert.equal(code, 0);
    assert.equal(json.ok, true);
    assert.ok(json.projects.some((p) => p.dir === 'app'));
    assert.ok(json.proposal.components.demo);
    assert.equal(json.existing, null);
    assert.equal(git(dir, 'status', '--porcelain'), before);
    assert.equal(fs.existsSync(path.join(dir, 'bobbin.yaml')), false);
});

test('@scan.script Sample run result: untagged test run with the sample ID exits 0 with code 0', () => {
    const dir = makeRepo({'test/a.test.js': "require('node:test')('plain', () => {});\n"});
    const step = JSON.stringify({
        name: 'test',
        cmd: ['node', '--test', '--test-name-pattern', '@{change}( |$)', 'test/a.test.js']
    });
    const {code, json} = scan(dir, ['try', step]);
    assert.equal(code, 0);
    assert.equal(json.ok, true);
    assert.equal(json.id, 'bobbin-scan.sample');
    assert.equal(json.code, 0);
    assert.equal(json.timedOut, false);
    assert.equal(json.zeroMatchCode, false);
    assert.equal(typeof json.tail, 'string');
});

test('@scan.script a step that exits non-zero is reported with exit 0', () => {
    const dir = makeRepo({});
    const step = JSON.stringify({name: 'bad', cmd: ['node', '-e', 'process.exit(3)']});
    const {code, json} = scan(dir, ['try', step]);
    assert.equal(code, 0);
    assert.equal(json.code, 3);
});

test('@scan.script a step whose program does not exist exits 2', () => {
    const dir = makeRepo({});
    const step = JSON.stringify({name: 'x', cmd: ['bobbin-no-such-program-xyz', '{id}']});
    const {code, json} = scan(dir, ['try', step]);
    assert.equal(code, 2);
    assert.equal(json.ok, false);
    assert.match(json.error, /not found|could not start/);
});

function writeIn(dir, rel, text) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), {recursive: true});
    fs.writeFileSync(path.join(dir, rel), text);
}

test('@scan.script Proposal validated from a file: unowned file exits 1 and nothing is written', () => {
    const dir = makeRepo({'README.md': 'hi\n', 'src/a.js': 'x\n'});
    git(dir, 'add', '.');
    const yaml = 'components:\n  app:\n    paths: ["src/**"]\n    tests: none\n';
    writeIn(dir, '.bobbin/scan/bobbin.yaml', yaml);
    const {code, json} = scan(dir, ['validate', '--file', '.bobbin/scan/bobbin.yaml']);
    assert.equal(code, 1);
    assert.equal(json.ok, false);
    assert.ok(json.errors.some((e) => e.message.includes('README.md')));
    assert.equal(fs.existsSync(path.join(dir, 'bobbin.yaml')), false);
});

test('@scan-merged-validate.script validate --file with flow-style steps and full ownership exits 0', () => {
    const dir = makeRepo({'README.md': 'hi\n'});
    git(dir, 'add', '.');
    const yaml = [
        'components:',
        '  repo:',
        '    paths: ["*"]',
        '    tests: none',
        '    story:',
        '      - { name: test, cmd: ["npm", "test", "--", "-t", "@{change}( |$)"] }',
        '',
    ].join('\n');
    writeIn(dir, '.bobbin/scan/bobbin.yaml', yaml);
    const {code, json} = scan(dir, ['validate', '--file', '.bobbin/scan/bobbin.yaml']);
    assert.equal(code, 0, JSON.stringify(json));
    assert.equal(json.ok, true);
});

test('@scan-merged-validate.script validate --file leaves .bobbin/ ignored by git', () => {
    const dir = makeRepo({'README.md': 'hi\n'});
    git(dir, 'add', '.');
    writeIn(dir, '.bobbin/scan/bobbin.yaml', 'components:\n  repo:\n    paths: ["*"]\n    tests: none\n');
    const {code} = scan(dir, ['validate', '--file', '.bobbin/scan/bobbin.yaml']);
    assert.equal(code, 0);
    git(dir, 'check-ignore', '.bobbin/scan/bobbin.yaml');
    const status = git(dir, 'status', '--porcelain').split('\n').filter((l) => l.includes('.bobbin'));
    assert.deepEqual(status, []);
});

test('@scan-merged-validate.script validate --file outside .bobbin/ and --stdin exit 2', () => {
    const dir = makeRepo({
        'README.md': 'hi\n',
        'bobbin.yaml': 'components:\n  repo:\n    paths: ["*"]\n    tests: none\n'
    });
    for (const f of ['bobbin.yaml', '../x.yaml', '.bobbin/../bobbin.yaml']) {
        const {code, json} = scan(dir, ['validate', '--file', f]);
        assert.equal(code, 2, f);
        assert.equal(json.ok, false);
    }
    const missing = scan(dir, ['validate', '--file', '.bobbin/scan/none.yaml']);
    assert.equal(missing.code, 2);
    const stdin = scan(dir, ['validate', '--stdin'], 'components: {}\n');
    assert.equal(stdin.code, 2);
    assert.equal(stdin.json.ok, false);
    assert.match(stdin.json.error, /unknown option/);
});

test('@scan-merged-validate.script detect reports componentsStyle and changes nothing', () => {
    const block = 'components:\n  repo:\n    paths: ["*"]\n    tests: none\n';
    const flow = 'components: { repo: { paths: ["*"], tests: none } }\n';
    for (const [yaml, want] of [[block, 'block'], [flow, 'flow']]) {
        const dir = makeRepo({'README.md': 'hi\n', 'bobbin.yaml': yaml});
        git(dir, 'add', '.');
        const before = git(dir, 'status', '--porcelain');
        const {code, json} = scan(dir, ['detect']);
        assert.equal(code, 0);
        assert.equal(json.existing.componentsStyle, want);
        assert.equal(git(dir, 'status', '--porcelain'), before);
    }
});

test('@scan.script validate without --stdin on a valid bobbin.yaml exits 0', () => {
    const dir = makeRepo({
        'README.md': 'hi\n',
        'bobbin.yaml': 'components:\n  repo:\n    paths: ["*"]\n    tests: none\n',
    });
    git(dir, 'add', '.');
    const {code, json} = scan(dir, ['validate']);
    assert.equal(code, 0);
    assert.equal(json.ok, true);
    assert.deepEqual(json.errors, []);
});

test('@scan.script an unknown subcommand and bad step JSON exit 2', () => {
    const dir = makeRepo({});
    const a = scan(dir, ['frobnicate']);
    assert.equal(a.code, 2);
    assert.equal(a.json.ok, false);
    const b = scan(dir, ['try', '{not json']);
    assert.equal(b.code, 2);
    assert.equal(b.json.ok, false);
});
