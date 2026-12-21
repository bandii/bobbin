'use strict';
// Scan script for bobbin-scan: prints ONE JSON line on stdout and never changes a file itself.
//   node scan.js detect
//   node scan.js try '<step JSON>'
//   node scan.js validate [--file <path inside .bobbin/>]
// detect and try change no file; validate --file may create .bobbin/.gitignore (ensureBobbinDir).
// Exit 0 done (try: the step ran, whatever its exit code), 1 validate found errors, 2 cannot run
// or bad arguments. Internal helper for the bobbin-scan skill, not a user CLI.
// Behavior: openspec/changes/scan (Decision 5).

const fs = require('fs');
const path = require('path');

const SAMPLE_ID = 'bobbin-scan.sample';

function print(result) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
}

function parseArgs(argv) {
    const positional = [];
    let file = null;
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--file') {
            i++;
            if (i >= argv.length || argv[i] === '') throw new Error('--file needs a path');
            file = argv[i];
        } else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
        else positional.push(a);
    }
    const [sub, ...rest] = positional;
    if (sub === 'detect') {
        if (rest.length || file !== null) throw new Error('usage: scan.js detect');
        return {sub};
    }
    if (sub === 'try') {
        if (rest.length !== 1 || file !== null) throw new Error("usage: scan.js try '<step JSON>'");
        return {sub, json: rest[0]};
    }
    if (sub === 'validate') {
        if (rest.length) throw new Error('usage: scan.js validate [--file <path inside .bobbin/>]');
        return {sub, file};
    }
    throw new Error(`unknown subcommand ${sub === undefined ? '(none)' : sub}; use "detect", "try" or "validate"`);
}

// Tracked files plus new files that git does not ignore, as `/` paths.
function listFiles(root) {
    const out = require('../lib/git.js').git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], root);
    return [...new Set(out.split('\0').filter(Boolean))].filter((f) => f !== '.bobbin' && !f.startsWith('.bobbin/'));
}

function readExisting(root) {
    const {loadConfig} = require('../lib/config.js');
    const loaded = loadConfig(root);
    if (loaded.status === 'missing') return null;
    if (loaded.status === 'invalid') {
        const at = loaded.line ? ` line ${loaded.line}` : '';
        throw new Error(`bobbin.yaml${at}: ${loaded.message}`);
    }
    return loaded.data;
}

function readRawConfig(root) {
    try {
        return fs.readFileSync(path.join(root, 'bobbin.yaml'), 'utf8');
    } catch (err) {
        if (err.code === 'ENOENT') return null;
        throw err;
    }
}

function detect(root) {
    const {detectProjects, buildProposal, componentsStyle} = require('../lib/scan.js');
    const files = listFiles(root);
    const readFile = (f) => {
        try {
            return fs.readFileSync(path.join(root, f), 'utf8');
        } catch {
            return null;
        }
    };
    const projects = detectProjects(files, readFile);
    const existing = readExisting(root);
    const result = buildProposal(projects, files, existing);
    const raw = readRawConfig(root);
    if (result.existing && raw !== null) result.existing.componentsStyle = componentsStyle(raw);
    print({
        ok: true,
        projects,
        proposal: result.proposal,
        questions: result.questions,
        existing: result.existing,
    });
    return 0;
}

// Documented "zero tests selected" exit codes: pytest 5, Microsoft.Testing.Platform 8.
function zeroMatch(cmd, code) {
    const program = path.basename(String((cmd && cmd[0]) || '')).toLowerCase().replace(/\.(exe|cmd|bat)$/, '');
    if (code === 5) return program === 'pytest' || program === 'python' || program === 'python3' || program === 'py';
    if (code === 8) return program === 'dotnet';
    return false;
}

async function tryStep(root, json) {
    const {runStep} = require('../lib/steps.js');
    let step;
    try {
        step = JSON.parse(json);
    } catch (err) {
        throw new Error(`the step is not valid JSON: ${err.message}`);
    }
    if (step === null || typeof step !== 'object' || Array.isArray(step)) throw new Error('the step must be a JSON object with name and cmd');
    if (!Array.isArray(step.cmd) || step.cmd.length === 0 || !step.cmd.every((a) => typeof a === 'string' && a !== '')) {
        throw new Error('the step needs "cmd": a non-empty argument array of strings');
    }
    for (const key of ['windows', 'macos']) {
        if (step[key] !== undefined && (!Array.isArray(step[key]) || step[key].length === 0 || !step[key].every((a) => typeof a === 'string'))) {
            throw new Error(`"${key}" must be a non-empty argument array of strings`);
        }
    }
    if (step.timeout_minutes !== undefined && !(typeof step.timeout_minutes === 'number' && step.timeout_minutes > 0)) {
        throw new Error('timeout_minutes must be a positive number');
    }
    const r = await runStep(step, {id: SAMPLE_ID, cwd: root});
    if (!r.started) throw new Error(r.tail || 'the step could not start');
    print({
        ok: true,
        id: SAMPLE_ID,
        cmd: r.cmd,
        code: r.code,
        timedOut: r.timedOut,
        tail: r.tail,
        zeroMatchCode: !r.timedOut && zeroMatch(r.cmd, r.code),
    });
    return 0;
}

function validate(root, file) {
    const {parseConfig} = require('../lib/config.js');
    const {validateConfig} = require('../lib/validate-config.js');
    let text;
    if (file !== null) {
        const {DIR, ensureBobbinDir} = require('../lib/bobbin-dir.js');
        const abs = path.resolve(root, file);
        const rel = path.relative(path.join(root, DIR), abs);
        if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
            throw new Error(`--file must be a path inside ${DIR}/, got ${file}`);
        }
        ensureBobbinDir(root);
        try {
            text = fs.readFileSync(abs, 'utf8');
        } catch (err) {
            if (err.code === 'ENOENT') throw new Error(`${file} not found`);
            throw err;
        }
    } else {
        try {
            text = fs.readFileSync(path.join(root, 'bobbin.yaml'), 'utf8');
        } catch (err) {
            if (err.code === 'ENOENT') throw new Error('bobbin.yaml not found; pass --file <path inside .bobbin/>');
            throw err;
        }
    }
    const parsed = parseConfig(text);
    if (parsed.status === 'invalid') {
        const at = parsed.line ? ` line ${parsed.line}` : '';
        throw new Error(`the YAML${at} cannot be read: ${parsed.message}`);
    }
    const r = validateConfig(parsed.data, {
        trackedFiles: listFiles(root),
        fileExists: (rel) => fs.existsSync(path.join(root, rel)),
        models: require('../lib/models.js').loadModels(),
    });
    print({ok: r.ok, errors: r.errors, warnings: r.warnings});
    return r.ok ? 0 : 1;
}

async function main() {
    try {
        const args = parseArgs(process.argv.slice(2));
        const root = require('../lib/git.js').mainCheckout(process.cwd());
        if (args.sub === 'detect') return detect(root);
        if (args.sub === 'try') return await tryStep(root, args.json);
        return validate(root, args.file);
    } catch (err) {
        print({ok: false, error: err && err.message ? err.message : String(err)});
        return 2;
    }
}

main().then((code) => {
    process.exitCode = code;
});
