'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {detectProjects, buildProposal} = require('../../plugin/lib/scan.js');
const {validateConfig} = require('../../plugin/lib/validate-config.js');
const {matchGlob} = require('../../plugin/lib/glob.js');

// An in-memory tree: { path: text }.
const read = (tree) => (p) => (p in tree ? tree[p] : null);

function scan(tree, existing) {
    const files = Object.keys(tree);
    const projects = detectProjects(files, read(tree));
    const built = buildProposal(projects, files, existing || null);
    return {files, projects, ...built};
}

function check(result) {
    const v = validateConfig(result.proposal, {trackedFiles: result.files});
    assert.deepEqual(v.errors, []);
    return v;
}

const csproj = (body = '') => `<Project Sdk="Microsoft.NET.Sdk">${body}</Project>`;
const xunitTests = (refs, extra = '') =>
    csproj(`<ItemGroup><PackageReference Include="xunit" Version="2.9.0" />${extra}</ItemGroup>
<ItemGroup>${refs.map((r) => `<ProjectReference Include="${r}" />`).join('\n')}</ItemGroup>`);
const pkg = (o) => JSON.stringify(o);

test('@scan.detect Two projects found', () => {
    const r = scan({
        'src/Core/Core.csproj': csproj(),
        'src/Core/Class1.cs': '',
        'web/package.json': pkg({name: 'web'}),
        'web/index.js': '',
        'README.md': '',
    });
    assert.deepEqual(Object.keys(r.proposal.components).sort(), ['core', 'repo', 'web']);
    assert.deepEqual(r.proposal.components.core.paths, ['src/Core/**']);
    assert.deepEqual(r.proposal.components.web.paths, ['web/**']);
    assert.equal(r.proposal.components.repo.tests, 'none');
    check(r);
});

test('@scan.detect Project reference becomes dependency (backslash and slash)', () => {
    const r = scan({
        'src/Core/Core.csproj': csproj(),
        'src/Util/Util.csproj': csproj(),
        'src/Api/Api.csproj': csproj(
            '<ItemGroup><ProjectReference Include="..\\Core\\Core.csproj" />\n<ProjectReference Include="../Util/Util.csproj"/></ItemGroup>',
        ),
    });
    assert.deepEqual(r.proposal.components.api.depends_on, ['core', 'util']);
    assert.equal(r.proposal.components.core.depends_on, undefined);
    check(r);
});

test('@epic-test-tags.brief-scan @scan.detect Test project joins the tested project', () => {
    const r = scan({
        'src/Core/Core.csproj': csproj(),
        'src/Core/A.cs': '',
        'test/Core.Tests/Core.Tests.csproj': xunitTests(['..\\..\\src\\Core\\Core.csproj']),
        'test/Core.Tests/ATests.cs': '',
    });
    assert.deepEqual(Object.keys(r.proposal.components).sort(), ['core', 'repo']);
    const core = r.proposal.components.core;
    assert.deepEqual(core.paths, ['src/Core/**', 'test/Core.Tests/**']);
    assert.deepEqual(core.tests, ['test/Core.Tests/**']);
    assert.deepEqual(core.story[0].cmd, ['dotnet', 'test', 'test/Core.Tests/Core.Tests.csproj', '--nologo', '--filter', 'epic={change}']);
    assert.deepEqual(core.component.map((s) => s.name), ['build', 'test']);
    check(r);
});

test('@scan.detect Workspace dependency', () => {
    const r = scan({
        'package.json': pkg({name: 'root', workspaces: ['packages/*'], scripts: {test: 'npm test -ws'}}),
        'packages/web/package.json': pkg({name: '@acme/web', dependencies: {'@acme/shared': '1.0.0', left: '1'}}),
        'packages/web/index.js': '',
        'packages/shared/package.json': pkg({name: '@acme/shared'}),
        'packages/shared/index.js': '',
    });
    assert.deepEqual(Object.keys(r.proposal.components).sort(), ['repo', 'shared', 'web']);
    assert.deepEqual(r.proposal.components.web.depends_on, ['shared']);
    assert.equal(r.proposal.full.length, 1);
    assert.deepEqual(r.proposal.full[0].cmd, ['npm', 'test']);
    assert.deepEqual(r.proposal.full[0].windows, ['npm.cmd', 'test']);
    check(r);
});

test('@epic-test-tags.brief-scan @scan.detect Go replace with a local path becomes dependency', () => {
    const r = scan({
        'app/go.mod': 'module example.com/acme/app\n\ngo 1.22\n\nreplace example.com/acme/lib => ../lib\n',
        'app/main.go': '',
        'app/main_test.go': '',
        'lib/go.mod': 'module example.com/acme/lib\n\nreplace (\n\texample.com/x v1.0.0 => example.com/y v1.0.1\n)\n',
        'lib/lib.go': '',
        'lib/lib_test.go': '',
    });
    assert.deepEqual(r.proposal.components.app.depends_on, ['lib']);
    assert.equal(r.proposal.components.lib.depends_on, undefined);
    assert.deepEqual(r.proposal.components.app.tests, ['app/**/*_test.go']);
    assert.deepEqual(r.proposal.components.app.story[0].cmd, ['go', 'test', './app/...', '-run', '/^{change}$']);
    check(r);
});

test('@epic-test-tags.brief-scan @scan.detect pytest pyproject.toml in [project] and [tool.poetry] forms', () => {
    const r = scan({
        'api/pyproject.toml': '[build-system]\nrequires = ["x"]\n\n[project]\nname = "acme-api"\ndependencies = ["pytest"]\n',
        'api/tests/test_a.py': '',
        'api/app.py': '',
        'tools/pyproject.toml': '[tool.poetry]\nname = "acme-tools"\n\n[tool.pytest.ini_options]\naddopts = "-q"\n',
        'tools/test/test_b.py': '',
    });
    assert.deepEqual(Object.keys(r.proposal.components).sort(), ['acme-api', 'acme-tools', 'repo']);
    assert.deepEqual(r.proposal.components['acme-api'].tests, ['api/tests/**']);
    assert.deepEqual(r.proposal.components['acme-tools'].tests, ['tools/test/**']);
    assert.deepEqual(r.proposal.components['acme-api'].story[0].cmd, ['python', '-m', 'pytest', 'api', '-m', '{change_safe}']);
    check(r);
});

test('@scan.detect A second project with the same name gets its folder name added', () => {
    const r = scan({
        'a/Core.csproj': csproj(),
        'tools/Core.csproj': csproj(),
        'tools/x.cs': '',
    });
    assert.deepEqual(Object.keys(r.proposal.components).sort(), ['core', 'core-tools', 'repo']);
    check(r);
});

test('@scan.detect A test project with several references raises test-project-ambiguous', () => {
    const r = scan({
        'src/A/A.csproj': csproj(),
        'src/B/B.csproj': csproj(),
        'test/AB.Tests/AB.Tests.csproj': xunitTests(['../../src/A/A.csproj', '../../src/B/B.csproj']),
    });
    const q = r.questions.filter((x) => x.kind === 'test-project-ambiguous');
    assert.equal(q.length, 1);
    assert.equal(q[0].component, 'ab-tests');
    assert.deepEqual(q[0].options, ['a', 'b']);
    assert.ok(r.proposal.components['ab-tests']);
    assert.deepEqual(r.proposal.components['ab-tests'].depends_on, ['a', 'b']);
    check(r);
});

test('@scan.detect A root package.json with workspaces is not a project', () => {
    const r = scan({
        'package.json': pkg({name: 'mono', workspaces: {packages: ['pkgs/*']}}),
        'pkgs/one/package.json': pkg({name: 'one'}),
    });
    assert.deepEqual(Object.keys(r.proposal.components).sort(), ['one', 'repo']);
    assert.equal(r.proposal.full, undefined);
});

test('@epic-test-tags.brief-scan @scan.detect Microsoft.Testing.Platform projects get --filter-trait', () => {
    const r = scan({
        'src/Core/Core.csproj': csproj(),
        'test/Core.Tests/Core.Tests.csproj': xunitTests(['../../src/Core/Core.csproj'], '').replace(
            '<ItemGroup>',
            '<PropertyGroup><UseMicrosoftTestingPlatformRunner>true</UseMicrosoftTestingPlatformRunner></PropertyGroup><ItemGroup>',
        ),
    });
    assert.deepEqual(r.proposal.components.core.story[0].cmd.slice(-2), ['--filter-trait', 'epic={change}']);
    check(r);
});

test('@epic-test-tags.brief-scan @scan.detect NUnit and MSTest use a TestCategory filter and a .sln gives a full step', () => {
    const r = scan({
        'App.sln': '',
        'src/Core/Core.csproj': csproj(),
        'test/Core.Tests/Core.Tests.csproj': csproj('<ItemGroup><PackageReference Include="NUnit" Version="4" /><ProjectReference Include="../../src/Core/Core.csproj" /></ItemGroup>'),
    });
    assert.deepEqual(r.proposal.components.core.story[0].cmd.slice(-2), ['--filter', 'TestCategory={change}']);
    assert.deepEqual(r.proposal.full, [{name: 'dotnet', cmd: ['dotnet', 'test', 'App.sln', '--nologo']}]);
    check(r);
});

test('@scan.detect Every tracked file has an owner', () => {
    const r = scan({
        'README.md': '',
        'docs/guide.md': '',
        '.github/ci.yml': '',
        'src/Core/Core.csproj': csproj(),
        'src/Core/A.cs': '',
        'src/Core/Inner/package.json': pkg({name: 'inner', devDependencies: {vitest: '1'}, scripts: {test: 'vitest'}}),
        'src/Core/Inner/a.test.ts': '',
        'src/misc/notes.txt': '',
        'src/top.txt': '',
        'test/Core.Tests/Core.Tests.csproj': xunitTests(['../../src/Core/Core.csproj']),
        'web/package.json': pkg({name: 'web'}),
        'web/a.js': '',
        'svc/go.mod': 'module x/svc\n',
        'svc/main.go': '',
    });
    const v = check(r);
    assert.deepEqual(v.errors, []);
    // no file has two owners
    const comps = r.proposal.components;
    for (const f of r.files) {
        const owners = Object.keys(comps).filter((n) => comps[n].paths.some((g) => matchGlob(g, f)));
        assert.equal(owners.length, 1, `${f} owned by ${owners.join(', ')}`);
    }
    assert.deepEqual(comps.core.paths, ['src/Core/*', 'test/Core.Tests/**']);
    assert.deepEqual(comps.repo.paths, ['*', '.github/**', 'docs/**', 'src/*', 'src/misc/**']);
});

test('@scan.detect A project in the repo root owns its folders and the root files go to repo', () => {
    const r = scan({
        'go.mod': 'module example.com/solo\n',
        'main.go': '',
        'internal/a.go': '',
        'internal/a_test.go': '',
        'docs/a.md': '',
        'README.md': '',
    });
    assert.deepEqual(r.proposal.components.solo.paths, ['internal/**']);
    assert.deepEqual(r.proposal.components.repo.paths, ['*', 'docs/**']);
    assert.deepEqual(r.proposal.full, [{name: 'go', cmd: ['go', 'test', './...']}]);
    check(r);
});

test('@scan.detect Node, Python and Go trees pass the validator without any tool installed', () => {
    const r = scan({
        'web/package.json': pkg({name: 'web', devDependencies: {jest: '29'}, scripts: {test: 'jest'}}),
        'web/src/a.spec.js': '',
        'lib/pyproject.toml': '[project]\nname = "lib"\n[tool.pytest.ini_options]\n',
        'lib/tests/test_a.py': '',
        'svc/go.mod': 'module example.com/svc\n',
        'svc/a_test.go': '',
        'CHANGELOG.md': '',
    });
    const v = check(r);
    assert.equal(r.proposal.models.worker, 'sonnet');
    assert.equal(r.proposal.components.web.models, undefined);
    assert.match(r.proposal.test_tagging, /Jest/);
    assert.match(r.proposal.test_tagging, /pytest/);
    assert.deepEqual(v.warnings, []);
});

test('@epic-test-tags.brief-scan @scan.detect npm on Windows', () => {
    const r = scan({
        'web/package.json': pkg({name: 'web', devDependencies: {vitest: '1'}, scripts: {test: 'vitest run'}}),
        'web/a.test.ts': '',
    });
    const web = r.proposal.components.web;
    for (const step of [...web.story, ...web.component]) {
        assert.equal(step.cmd[0], 'npm');
        assert.equal(step.windows[0], 'npm.cmd');
        assert.deepEqual(step.windows.slice(1), step.cmd.slice(1));
    }
    assert.deepEqual(web.story[0].cmd, ['npm', 'test', '--prefix', 'web', '--', '-t', '@{change}( |$)']);
    check(r);
});

test('@scan.detect Existing config: one new project gives one new component', () => {
    const tree = {
        'src/Core/Core.csproj': csproj(),
        'src/Core/A.cs': '',
        'web/package.json': pkg({name: 'web'}),
        'web/a.js': '',
        'README.md': '',
    };
    const existing = {
        components: {
            core: {paths: ['src/**'], tests: 'none'},
            repo: {paths: ['*'], tests: 'none'},
        },
    };
    const r = scan(tree, existing);
    assert.deepEqual(r.existing.components, ['core', 'repo']);
    assert.equal(r.existing.newComponents.length, 1);
    assert.equal(r.existing.newComponents[0].name, 'web');
    assert.deepEqual(r.existing.newComponents[0].component.paths, ['web/**']);
});

test('@scan.detect Existing config: nothing new gives no new components', () => {
    const tree = {'src/Core/Core.csproj': csproj(), 'src/Core/A.cs': '', 'README.md': ''};
    const existing = {
        components: {
            everything: {paths: ['src/**'], tests: 'none'},
            repo: {paths: ['*'], tests: 'none'}
        }
    };
    const r = scan(tree, existing);
    assert.deepEqual(r.existing.newComponents, []);
    assert.deepEqual(r.questions, []);
});

test('@scan.detect Two test scripts give a test-command question', () => {
    const r = scan({
        'web/package.json': pkg({
            name: 'web',
            devDependencies: {vitest: '1'},
            scripts: {test: 'vitest run', 'test:unit': 'vitest run unit', 'test:watch': 'vitest'},
        }),
        'web/a.test.ts': '',
    });
    const q = r.questions.filter((x) => x.kind === 'test-command');
    assert.equal(q.length, 1);
    assert.equal(q[0].component, 'web');
    assert.deepEqual(q[0].options, ['npm test', 'npm run test:unit']);
});

test('@scan.detect An unknown framework gives untaggable and no story step', () => {
    const r = scan({
        'web/package.json': pkg({name: 'web', devDependencies: {mocha: '10'}, scripts: {test: 'mocha'}}),
        'web/test/a.js': '',
    });
    assert.ok(r.questions.some((x) => x.kind === 'untaggable' && x.component === 'web'));
    assert.equal(r.proposal.components.web.story, undefined);
    assert.ok(r.proposal.components.web.component.length > 0);
    check(r);
});

test('@scan.detect A known framework without test files gives no-tests-found', () => {
    const r = scan({
        'web/package.json': pkg({name: 'web', devDependencies: {vitest: '1'}, scripts: {test: 'vitest'}}),
        'web/a.js': '',
    });
    assert.ok(r.questions.some((x) => x.kind === 'no-tests-found' && x.component === 'web'));
    assert.equal(r.proposal.components.web.tests, 'none');
    check(r);
});

test('@scan.detect A tests folder without pytest gives unknown-framework', () => {
    const r = scan({
        'py/pyproject.toml': '[project]\nname = "py"\n',
        'py/tests/test_a.py': '',
    });
    assert.ok(r.questions.some((x) => x.kind === 'unknown-framework' && x.component === 'py'));
    check(r);
});

test('@scan-merged-validate.script componentsStyle: block and flow cases', () => {
    const {componentsStyle} = require('../../plugin/lib/scan.js');
    const cases = [
        ['components:\n  api:\n    paths: ["src/**"]\n', 'block'],
        ['components:   # mine\n  api: { paths: ["src/**"], tests: none }\n', 'block'],
        ['components: { api: { paths: ["src/**"], tests: none } }', 'flow'],
        ['components: &c\n  api: { paths: ["src/**"] }\n', 'flow'],
        ['components: !!map\n  api: { paths: ["src/**"] }\n', 'flow'],
        ['x:\n  components:\n    a: 1\n', 'flow'],
        ['models: {}\n', 'flow'],
    ];
    for (const [text, want] of cases) {
        assert.equal(componentsStyle(text), want, JSON.stringify(text));
        assert.equal(componentsStyle(text.replace(/\n/g, '\r\n')), want, `CRLF ${JSON.stringify(text)}`);
    }
});

test('@scan-merged-validate.script Existing config: new package depending on a covered package depends on the existing component', () => {
    const tree = {
        'web/package.json': pkg({name: 'web', dependencies: {shared: '1.0.0'}}),
        'web/a.js': '',
        'shared/package.json': pkg({name: 'shared'}),
        'shared/b.js': '',
        'README.md': '',
    };
    const existing = {
        components: {
            lib: {paths: ['shared/**'], tests: 'none'},
            repo: {paths: ['*'], tests: 'none'},
        },
    };
    const r = scan(tree, existing);
    assert.equal(r.existing.newComponents[0].name, 'web');
    assert.deepEqual(r.existing.newComponents[0].component.depends_on, ['lib']);
});

test('@scan.detect A repo without any project has only the repo component', () => {
    const r = scan({'README.md': '', 'docs/a.md': ''});
    assert.equal(r.projects.length, 0);
    assert.deepEqual(Object.keys(r.proposal.components), ['repo']);
    check(r);
});

test('@epic-test-tags.brief-scan filters and notes match the change-tag table for every framework', () => {
    const r = scan({
        'App.sln': '',
        'src/Core/Core.csproj': csproj(),
        'test/Core.Tests/Core.Tests.csproj': xunitTests(['../../src/Core/Core.csproj']),
        'web/package.json': pkg({name: 'web', devDependencies: {vitest: '1'}, scripts: {test: 'vitest run'}}),
        'web/a.test.ts': '',
        'ui/package.json': pkg({name: 'ui', devDependencies: {jest: '29'}, scripts: {test: 'jest'}}),
        'ui/a.spec.js': '',
        'tool/package.json': pkg({name: 'tool', scripts: {test: 'node --test test/'}}),
        'tool/test/a.test.js': '',
        'lib/pyproject.toml': '[project]\nname = "lib"\n[tool.pytest.ini_options]\n',
        'lib/tests/test_a.py': '',
        'svc/go.mod': 'module example.com/svc\n',
        'svc/a_test.go': '',
    });
    const c = r.proposal.components;
    assert.deepEqual(c.core.story[0].cmd.slice(-2), ['--filter', 'epic={change}']);
    assert.deepEqual(c.web.story[0].cmd.slice(-2), ['-t', '@{change}( |$)']);
    assert.deepEqual(c.ui.story[0].cmd.slice(-2), ['-t', '@{change}( |$)']);
    assert.deepEqual(c.tool.story[0].cmd.slice(2, 4), ['--test-name-pattern', '@{change}( |$)']);
    assert.deepEqual(c.lib.story[0].cmd.slice(-2), ['-m', '{change_safe}']);
    assert.deepEqual(c.svc.story[0].cmd.slice(-2), ['-run', '/^{change}$']);
    for (const comp of Object.values(c)) {
        for (const s of comp.story || []) assert.ok(!/\{id(_safe)?\}/.test(s.cmd.join(' ')), s.cmd.join(' '));
    }
    const n = r.proposal.test_tagging;
    assert.match(n, /\[Trait\("epic", "<change>"\)\]/);
    assert.match(n, /Vitest: start the test name with "@<change>"/);
    assert.match(n, /Jest: start the test name with "@<change>"/);
    assert.match(n, /node:test: start the test name with "@<change>"/);
    assert.match(n, /@pytest\.mark\.<change_safe>[\s\S]*register the marker/);
    assert.match(n, /t\.Run\("<change>"/);
    assert.ok(!n.includes('<story-id>'));
});
