'use strict';
// Project detection for bobbin-scan. Pure: `files` is a list of repo-relative paths with "/",
// `readFile(path)` returns the text of a file or null. Nothing here runs a build or test tool,
// and markers are read with plain patterns (no XML or TOML parser). Anything the patterns
// cannot decide becomes a question, not a guess.
//
//   detectProjects(files, readFile) -> projects (an array) with the extra properties
//       `solutions` (*.sln paths), `rootTest` (workspace root has a test script) and
//       `questions` (see below).
//   buildProposal(projects, files, existing) -> { proposal, questions, existing }
//       `proposal` is a config object that passes validateConfig; `existing` is null without a
//       parsed bobbin.yaml, otherwise { components, newComponents: [{ name, component }] }.
//       The script adds `componentsStyle` ("block" | "flow", see componentsStyle(text)) to it.
//
// A question is { component, kind, message, options } with kind one of test-command,
// no-tests-found, untaggable, test-project-ambiguous, unknown-framework.

const {DEFAULTS} = require('./validate-config.js');
const {matchGlob} = require('./glob.js');

const REPO = 'repo';
const ROOT_SKIPPED = ['docs', '.github'];

const dirOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const baseOf = (p) => p.slice(p.lastIndexOf('/') + 1);
const sanitize = (s) => s.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'project';

// Resolves a relative reference ("..\Core\Core.csproj") against a folder; null when it leaves the repo.
function resolveRel(dir, rel) {
    const parts = dir ? dir.split('/') : [];
    for (const seg of rel.replace(/\\/g, '/').split('/')) {
        if (seg === '' || seg === '.') continue;
        if (seg === '..') {
            if (!parts.length) return null;
            parts.pop();
        } else parts.push(seg);
    }
    return parts.join('/');
}

function attrValues(text, tag) {
    const out = [];
    const re = new RegExp(`<${tag}\\b[^>]*?\\bInclude\\s*=\\s*["']([^"']+)["']`, 'gi');
    for (const m of text.matchAll(re)) out.push(m[1]);
    return out;
}

function readDotnet(file, text) {
    const xml = (text || '').replace(/<!--[\s\S]*?-->/g, '');
    const packages = attrValues(xml, 'PackageReference').map((s) => s.toLowerCase());
    let framework = null;
    if (packages.some((n) => n.startsWith('xunit'))) framework = 'xunit';
    else if (packages.some((n) => n.startsWith('nunit'))) framework = 'nunit';
    else if (packages.some((n) => n.startsWith('mstest'))) framework = 'mstest';
    const mtp = /TestingPlatformDotnetTestSupport|UseMicrosoftTestingPlatformRunner/.test(xml);
    const dir = dirOf(file);
    return {
        kind: 'dotnet',
        file,
        dir,
        baseName: sanitize(baseOf(file).replace(/\.csproj$/i, '')),
        framework,
        mtp,
        isTest: Boolean(framework) || mtp || packages.includes('microsoft.net.test.sdk'),
        refs: attrValues(xml, 'ProjectReference').map((r) => resolveRel(dir, r)).filter((r) => r !== null),
    };
}

function readNode(file, text) {
    const dir = dirOf(file);
    let pkg = {};
    try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object') pkg = parsed;
    } catch {
        pkg = {};
    }
    const scripts = pkg.scripts && typeof pkg.scripts === 'object' ? pkg.scripts : {};
    const deps = {...(pkg.dependencies || {}), ...(pkg.devDependencies || {})};
    const test = typeof scripts.test === 'string' && !/no test specified/i.test(scripts.test) ? scripts.test : null;
    let framework = null;
    if ('vitest' in deps) framework = 'vitest';
    else if ('jest' in deps) framework = 'jest';
    else if (test && /node\s+--test/.test(test)) framework = 'node-test';
    const testScripts = Object.keys(scripts).filter((k) => (k === 'test' || k.startsWith('test:')) && !/watch|coverage/i.test(k));
    const pkgName = typeof pkg.name === 'string' && pkg.name ? pkg.name : null;
    return {
        kind: 'node',
        file,
        dir,
        baseName: sanitize(pkgName ? pkgName.replace(/^@[^/]+\//, '') : baseOf(dir) || 'root'),
        pkgName,
        framework,
        hasTestScript: Boolean(test),
        testScripts,
        depNames: Object.keys(deps),
        workspaces: pkg.workspaces,
    };
}

function readPython(file, text) {
    const dir = dirOf(file);
    let section = '';
    let name = null;
    for (const line of text.split(/\r?\n/)) {
        const header = line.match(/^\s*\[([^\]]+)\]\s*(?:#.*)?$/);
        if (header) {
            section = header[1].trim();
            continue;
        }
        if ((section === 'project' || section === 'tool.poetry') && !name) {
            const m = line.match(/^\s*name\s*=\s*["']([^"']+)["']/);
            if (m) name = m[1];
        }
    }
    return {
        kind: 'python',
        file,
        dir,
        baseName: sanitize(name || baseOf(dir) || 'root'),
        framework: /pytest/i.test(text) ? 'pytest' : null,
    };
}

function readGo(file, text) {
    const dir = dirOf(file);
    const mod = text.match(/^\s*module\s+(\S+)/m);
    let segments = mod ? mod[1].replace(/["`]/g, '').split('/') : [];
    if (segments.length > 1 && /^v\d+$/.test(segments[segments.length - 1])) segments = segments.slice(0, -1);
    const refs = [];
    for (const line of text.split(/\r?\n/)) {
        const m = line.match(/=>\s*["']?(\.{1,2}(?:\/[^\s"']*)?)["']?\s*(?:\/\/.*)?$/);
        if (m) {
            const target = resolveRel(dir, m[1]);
            if (target !== null) refs.push(target ? `${target}/go.mod` : 'go.mod');
        }
    }
    return {
        kind: 'go',
        file,
        dir,
        baseName: sanitize(segments[segments.length - 1] || baseOf(dir) || 'root'),
        framework: 'go',
        refs,
    };
}

// Names: a second component with the same name gets the folder name added (core, core-tools).
function assignNames(list, reserved, nameOf, setName) {
    const used = new Set(reserved);
    for (const p of list) {
        const base = nameOf(p);
        let name = base;
        if (used.has(name)) {
            const last = sanitize(baseOf(p.dir) || 'root');
            const flat = sanitize(p.dir.replace(/\//g, '-') || 'root');
            name = [`${base}-${last}`, `${base}-${flat}`].find((c) => !used.has(c));
            for (let i = 2; !name; i++) if (!used.has(`${base}-${i}`)) name = `${base}-${i}`;
        }
        used.add(name);
        setName(p, name);
    }
}

function detectProjects(files, readFile) {
    const read = (f) => {
        try {
            const t = readFile(f);
            return typeof t === 'string' ? t : null;
        } catch {
            return null;
        }
    };
    const sorted = [...files].filter((f) => !/(^|\/)node_modules\//.test(f)).sort();
    const solutions = [];
    const raw = [];
    let rootTest = false;

    for (const file of sorted) {
        const base = baseOf(file);
        const text = /\.sln$/i.test(base) ? '' : read(file);
        if (/\.sln$/i.test(base)) solutions.push(file);
        else if (text === null) continue;
        else if (/\.csproj$/i.test(base)) raw.push(readDotnet(file, text));
        else if (base === 'package.json') {
            const node = readNode(file, text);
            if (node.dir === '' && node.workspaces) rootTest = node.hasTestScript;
            else raw.push(node);
        } else if (base === 'pyproject.toml') raw.push(readPython(file, text));
        else if (base === 'go.mod') raw.push(readGo(file, text));
    }

    // .NET: a test project that references exactly one project joins it.
    const csproj = new Map(raw.filter((p) => p.kind === 'dotnet').map((p) => [p.file.toLowerCase(), p]));
    const merged = new Set();
    const ambiguous = new Map();
    for (const p of raw) {
        if (p.kind !== 'dotnet') continue;
        p.refProjects = [...new Set(p.refs.map((r) => csproj.get(r.toLowerCase())).filter((r) => r && r !== p))];
        p.testProjects = [];
    }
    for (const p of raw) {
        if (p.kind !== 'dotnet' || !p.framework) continue;
        if (p.refProjects.length === 1 && !p.refProjects[0].framework) {
            p.mergedInto = p.refProjects[0];
            merged.add(p);
        } else if (p.refProjects.length > 1) ambiguous.set(p, p.refProjects);
    }
    for (const p of raw) {
        if (p.kind !== 'dotnet') continue;
        const tp = {file: p.file, dir: p.dir, framework: p.framework, mtp: p.mtp};
        if (p.mergedInto) {
            p.mergedInto.testProjects.push(tp);
            if (!p.mergedInto.framework) {
                p.mergedInto.framework = p.framework;
                p.mergedInto.mtp = p.mtp;
            }
        } else if (p.isTest) p.testProjects.push(tp);
    }

    const projects = raw.filter((p) => !merged.has(p));
    assignNames(projects, [REPO], (p) => p.baseName, (p, n) => {
        p.name = n;
    });

    // dependencies, as marker paths; buildProposal turns them into component names
    const byPkg = new Map(projects.filter((p) => p.kind === 'node' && p.pkgName).map((p) => [p.pkgName, p]));
    for (const p of projects) {
        if (p.kind === 'dotnet') p.dependsOn = p.refProjects.map((r) => r.file);
        else if (p.kind === 'node') p.dependsOn = p.depNames.map((d) => byPkg.get(d)).filter(Boolean).map((d) => d.file);
        else if (p.kind === 'go') p.dependsOn = p.refs;
        else p.dependsOn = [];
        p.dependsOn = [...new Set(p.dependsOn)].filter((k) => k !== p.file);
    }

    const questions = [];
    const nameOfFile = new Map(projects.map((p) => [p.file.toLowerCase(), p.name]));
    for (const p of projects) {
        if (p.kind === 'dotnet' && ambiguous.has(p)) {
            const names = ambiguous.get(p).map((r) => nameOfFile.get(r.file.toLowerCase()) || r.baseName);
            questions.push({
                component: p.name,
                kind: 'test-project-ambiguous',
                message: `Test project ${p.file} references several projects (${names.join(', ')}); which one does it test?`,
                options: names,
            });
        }
        if (p.kind === 'dotnet' && p.isTest && !p.framework && !p.mtp) {
            p.untaggable = true;
        }
        if (p.kind === 'node') {
            if (p.testScripts.length >= 2) {
                questions.push({
                    component: p.name,
                    kind: 'test-command',
                    message: `${p.file} has several test scripts (${p.testScripts.join(', ')}); which one runs the unit tests?`,
                    options: p.testScripts.map((s) => (s === 'test' ? 'npm test' : `npm run ${s}`)),
                });
            }
            if (!p.framework && p.hasTestScript) p.untaggable = true;
        }
        if (p.kind === 'python' && !p.framework) {
            const prefix = p.dir ? `${p.dir}/` : '';
            if (sorted.some((f) => f.startsWith(`${prefix}tests/`) || f.startsWith(`${prefix}test/`))) {
                questions.push({
                    component: p.name,
                    kind: 'unknown-framework',
                    message: `${p.file} has a tests folder but no known test framework (pytest); how are its tests run?`,
                    options: [],
                });
            }
        }
        if (p.untaggable) {
            questions.push({
                component: p.name,
                kind: 'untaggable',
                message: `The test framework of ${p.file} is not one of xUnit, NUnit, MSTest, Vitest, Jest, node:test, pytest or Go; tests cannot be selected by their change tag`,
                options: [],
            });
        }
    }

    projects.solutions = solutions;
    projects.rootTest = rootTest;
    projects.questions = questions;
    return projects;
}

// --- proposal --------------------------------------------------------------------------------

function npmStep(name, args) {
    return {name, cmd: ['npm', ...args], windows: ['npm.cmd', ...args]};
}

// Globs that cover the wanted files below `dir` and no other file. A folder whose files are all
// wanted collapses to `<dir>/**`. The repository root never collapses, so the result stays readable.
function cover(dir, fileSet, want, isRoot) {
    const wanted = fileSet.filter(want);
    if (!wanted.length) return [];
    if (!isRoot && wanted.length === fileSet.length) return [`${dir}/**`];
    const prefix = dir ? `${dir}/` : '';
    const direct = fileSet.filter((f) => !f.slice(prefix.length).includes('/'));
    const wantedDirect = direct.filter(want);
    const out = [];
    if (wantedDirect.length) {
        if (wantedDirect.length === direct.length) out.push(`${prefix}*`);
        else out.push(...wantedDirect);
    }
    const subs = new Set();
    for (const f of fileSet) {
        const rest = f.slice(prefix.length);
        if (rest.includes('/')) subs.add(prefix + rest.split('/')[0]);
    }
    for (const s of [...subs].sort()) {
        out.push(...cover(s, fileSet.filter((f) => f.startsWith(`${s}/`)), want, false));
    }
    return out;
}

const TAGGING = {
    xunit: '- xUnit: put [Trait("epic", "<change>")] on every test method or class.',
    nunit: '- NUnit: put [Category("<change>")] on every test method or class.',
    mstest: '- MSTest: put [TestCategory("<change>")] on every test method or class.',
    vitest: '- Vitest: start the test name with "@<change>", for example it(\'@<change> does x\', ...).',
    jest: '- Jest: start the test name with "@<change>", for example it(\'@<change> does x\', ...).',
    'node-test': '- node:test: start the test name with "@<change>", for example test(\'@<change> does x\', ...).',
    pytest: '- pytest: put @pytest.mark.<change_safe> on every test (<change_safe> is the change name with every character other than letters and digits written as "_"), and register the marker (markers in pytest.ini or pyproject.toml).',
    go: '- Go: wrap the test body in a subtest named after the change, t.Run("<change>", func(t *testing.T) {...}).',
};

function buildProposal(input, files, existing) {
    const projects = Array.isArray(input) ? input : (input && input.projects) || [];
    const solutions = projects.solutions || [];
    const detectQuestions = projects.questions || [];
    const existingNames = existing && existing.components && typeof existing.components === 'object'
        ? Object.keys(existing.components)
        : [];
    const existingGlobs = existingNames.flatMap((n) => {
        const c = existing.components[n];
        return c && Array.isArray(c.paths) ? c.paths.filter((g) => typeof g === 'string') : [];
    });
    const sortedFiles = [...files].sort();
    const underDir = (dir) => (dir ? sortedFiles.filter((f) => f.startsWith(`${dir}/`)) : sortedFiles);

    // Who owns a file: the deepest project folder, else a root project for files in its folders.
    const entries = [];
    let rootProject = null;
    for (const p of projects) {
        if (p.dir === '') rootProject = rootProject || p;
        else entries.push({dir: p.dir, project: p});
        for (const tp of p.testProjects || []) if (tp.dir !== p.dir && tp.dir !== '') entries.push({
            dir: tp.dir,
            project: p
        });
    }
    const ownerCache = new Map();

    function ownerOf(file) {
        if (ownerCache.has(file)) return ownerCache.get(file);
        let best = null;
        for (const e of entries) {
            if (file.startsWith(`${e.dir}/`) && (!best || e.dir.length > best.dir.length)) best = e;
        }
        let owner = best ? best.project : null;
        if (!owner && rootProject && file.includes('/') && !ROOT_SKIPPED.includes(file.split('/')[0])) owner = rootProject;
        ownerCache.set(file, owner);
        return owner;
    }

    const ownedBy = new Map(projects.map((p) => [p, []]));
    for (const f of sortedFiles) {
        const o = ownerOf(f);
        if (o) ownedBy.get(o).push(f);
    }

    // Existing config: a project is new when no existing component's paths cover its folders.
    const covering = new Map();
    if (existing) {
        for (const p of projects) {
            const samples = ownedBy.get(p).slice();
            if (p.dir !== '') samples.push(`${p.dir}/x`);
            for (const tp of p.testProjects || []) if (tp.dir !== '') samples.push(`${tp.dir}/x`);
            for (const n of existingNames) {
                const c = existing.components[n];
                const globs = c && Array.isArray(c.paths) ? c.paths.filter((g) => typeof g === 'string') : [];
                if (globs.some((g) => samples.some((s) => safeMatch(g, s)))) {
                    covering.set(p, n);
                    break;
                }
            }
        }
    }

    function safeMatch(g, s) {
        try {
            return matchGlob(g, s);
        } catch {
            return false;
        }
    }

    // Names: a new project must not reuse the name of an existing component.
    const names = new Map(projects.map((p) => [p, p.name]));
    const renamed = new Map();
    if (existing) {
        const taken = new Set([...names.values(), ...existingNames, REPO]);
        for (const p of projects) {
            if (covering.has(p) || !existingNames.includes(p.name)) continue;
            taken.delete(p.name);
            const last = sanitize(baseOf(p.dir) || 'root');
            let name = `${p.name}-${last}`;
            for (let i = 2; taken.has(name); i++) name = `${p.name}-${last}-${i}`;
            taken.add(name);
            names.set(p, name);
            renamed.set(p.name, name);
        }
    }
    const byKey = new Map();
    for (const p of projects) {
        byKey.set(p.file.toLowerCase(), p);
        for (const tp of p.testProjects || []) byKey.set(tp.file.toLowerCase(), p);
    }

    const questions = detectQuestions.map((q) => ({...q, component: renamed.get(q.component) || q.component}));
    const components = {};
    let rootTakesRoot = false;
    const forProject = new Map();

    for (const p of projects) {
        const name = names.get(p);
        const dirs = [p.dir];
        for (const tp of p.testProjects || []) if (tp.dir !== p.dir && !(p.dir && tp.dir.startsWith(`${p.dir}/`))) dirs.push(tp.dir);
        let paths = [];
        for (const d of [...new Set(dirs)]) paths.push(...cover(d, underDir(d), (f) => ownerOf(f) === p, d === ''));
        paths = [...new Set(paths)];
        if (paths.length === 0 && p.dir === '') rootTakesRoot = true;
        if (paths.length === 0) paths = p.dir === '' ? ['*'] : [`${p.dir}/**`];

        const comp = {paths, tests: 'none'};
        const story = [];
        const component = [];
        const d = p.dir;
        const under = d ? `${d}/` : '';
        const hasFile = (re) => sortedFiles.some((f) => f.startsWith(under) && re.test(f.slice(under.length)));
        const keepGlobs = (globs) => globs.filter((g) => sortedFiles.some((f) => matchGlob(g, f)));
        let testGlobs = [];
        let known = true;

        if (p.kind === 'dotnet') {
            testGlobs = (p.testProjects || []).map((tp) => `${tp.dir ? `${tp.dir}/` : ''}**`);
            const tps = p.testProjects || [];
            if (tps.length && !tps.some((tp) => tp.file === p.file)) component.push({
                name: 'build',
                cmd: ['dotnet', 'build', p.file]
            });
            for (const tp of tps) {
                const suffix = tps.length > 1 ? `-${sanitize(baseOf(tp.dir) || 'root')}` : '';
                let filter = null;
                if (tp.mtp) filter = ['--filter-trait', 'epic={change}'];
                else if (tp.framework === 'xunit') filter = ['--filter', 'epic={change}'];
                else if (tp.framework === 'nunit' || tp.framework === 'mstest') filter = ['--filter', 'TestCategory={change}'];
                if (filter) story.push({
                    name: `test${suffix}`,
                    cmd: ['dotnet', 'test', tp.file, '--nologo', ...filter]
                });
                component.push({name: `test${suffix}`, cmd: ['dotnet', 'test', tp.file, '--nologo']});
            }
            known = tps.length > 0;
        } else if (p.kind === 'node') {
            const prefix = d ? ['--prefix', d] : [];
            if (p.framework === 'vitest' || p.framework === 'jest') {
                testGlobs = keepGlobs([`${under}**/*.test.*`, `${under}**/*.spec.*`]);
                story.push(npmStep('test', ['test', ...prefix, '--', '-t', '@{change}( |$)']));
                component.push(npmStep('test', ['test', ...prefix]));
            } else if (p.framework === 'node-test') {
                testGlobs = keepGlobs([`${under}test/**`]);
                story.push({
                    name: 'test',
                    cmd: ['node', '--test', '--test-name-pattern', '@{change}( |$)', `${under}test/**/*.test.js`]
                });
                component.push({name: 'test', cmd: ['node', '--test', `${under}test/**/*.test.js`]});
            } else {
                known = false;
                if (p.hasTestScript) {
                    testGlobs = keepGlobs([`${under}**/*.test.*`, `${under}**/*.spec.*`, `${under}test/**`, `${under}tests/**`]);
                    component.push(npmStep('test', ['test', ...prefix]));
                }
            }
        } else if (p.kind === 'python') {
            if (p.framework === 'pytest') {
                testGlobs = keepGlobs([`${under}tests/**`, `${under}test/**`]);
                story.push({name: 'test', cmd: ['python', '-m', 'pytest', d || '.', '-m', '{change_safe}']});
                component.push({name: 'test', cmd: ['python', '-m', 'pytest', d || '.']});
            } else known = false;
        } else if (p.kind === 'go') {
            testGlobs = keepGlobs([`${under}**/*_test.go`]);
            const target = d ? `./${d}/...` : './...';
            story.push({name: 'test', cmd: ['go', 'test', target, '-run', '/^{change}$']});
            component.push({name: 'test', cmd: ['go', 'test', target]});
        }

        if (testGlobs.length) comp.tests = testGlobs;
        else if (known && p.kind !== 'dotnet') {
            // a known framework with no matching test file
            questions.push({
                component: name,
                kind: 'no-tests-found',
                message: `${p.file} uses ${p.framework} but no test files were found under ${d || 'the repository root'}; where are its tests?`,
                options: [],
            });
        }
        const depNames = [];
        for (const key of p.dependsOn || []) {
            const dep = byKey.get(key.toLowerCase());
            if (!dep || dep === p) continue;
            const depName = covering.has(dep) && !covering.has(p) ? covering.get(dep) : names.get(dep);
            if (!depNames.includes(depName)) depNames.push(depName);
        }
        if (depNames.length) comp.depends_on = depNames.sort();
        if (story.length) comp.story = story;
        if (component.length) comp.component = component;
        components[name] = comp;
        forProject.set(p, name);
    }

    // the repo component owns every file no project owns
    let repoPaths = cover('', sortedFiles, (f) => !ownerOf(f), true);
    if (rootTakesRoot) repoPaths = repoPaths.filter((g) => g !== '*');
    else if (!repoPaths.includes('*')) repoPaths.unshift('*');
    if (repoPaths.length === 0) repoPaths = ['docs/**'];
    components[REPO] = {paths: repoPaths, tests: 'none'};

    const full = [];
    if (solutions.length === 1 && projects.some((p) => p.kind === 'dotnet' && (p.testProjects || []).length)) {
        full.push({name: 'dotnet', cmd: ['dotnet', 'test', solutions[0], '--nologo']});
    }
    if (projects.rootTest) full.push(npmStep('npm', ['test']));
    if (projects.some((p) => p.kind === 'go' && p.dir === '')) full.push({name: 'go', cmd: ['go', 'test', './...']});

    const frameworks = [...new Set(projects.flatMap((p) => [p.framework, ...(p.testProjects || []).map((t) => t.framework)]).filter(Boolean))];
    const tagging = ['Every test a story adds or changes carries the change tag, so the story step can select it.'];
    for (const fw of ['xunit', 'nunit', 'mstest', 'vitest', 'jest', 'node-test', 'pytest', 'go']) {
        if (frameworks.includes(fw)) tagging.push(TAGGING[fw]);
    }
    if (projects.some((p) => p.mtp || (p.testProjects || []).some((t) => t.mtp))) {
        tagging.push('- Microsoft.Testing.Platform projects select tests with --filter-trait epic=<change>.');
    }

    const proposal = {test_tagging: `${tagging.join('\n')}\n`, components};
    if (full.length) proposal.full = full;
    proposal.models = {...DEFAULTS.models};

    if (!existing) return {proposal, questions, existing: null};

    const newComponents = [];
    for (const p of projects) {
        if (covering.has(p)) continue;
        newComponents.push({name: names.get(p), component: components[names.get(p)]});
    }
    const newNames = new Set(newComponents.map((c) => c.name));
    return {
        proposal,
        questions: questions.filter((q) => newNames.has(q.component)),
        existing: {components: existingNames, newComponents},
    };
}

// 'block' only for a top-level `components:` line with nothing after the colon but an optional
// comment; every other case (flow map, anchor, tag, missing line) is 'flow'.
function componentsStyle(text) {
    for (const line of String(text).split(/\r?\n/)) {
        if (/^components:[ \t]*(#.*)?$/.test(line)) return 'block';
    }
    return 'flow';
}

module.exports = {detectProjects, buildProposal, componentsStyle};
