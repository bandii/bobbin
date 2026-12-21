'use strict';
// Validates a parsed bobbin.yaml against the project-config spec. `validateConfig` is pure:
// tracked files, file existence and the model list are passed in. `checkConfig` gathers them
// from a real repository. Both return every problem at once:
//   { ok, errors: [{ code, message, where }], warnings: [...], config }
// where `config` has the defaults filled in and each component's effective `models`.

const fs = require('fs');
const path = require('path');
const {execFileSync} = require('child_process');
const {loadConfig, CONFIG_FILE} = require('./config.js');
const {matchGlob} = require('./glob.js');
const {findCycle} = require('./graph.js');
const modelsLib = require('./models.js');
const skillsLib = require('./skills.js');

const DEFAULTS = Object.freeze({
    retries: {worker: 2, escalator: 1, max_failed_verifications: 3},
    models: {worker: 'sonnet', escalator: 'opus', fixer: 'opus'},
    parallel: {max_workers: 3},
});
const DEFAULT_TIMEOUT_MINUTES = 10;
// Smallest allowed value per limit; everything else must be an integer >= 1.
const LIMIT_MIN = {retries: {escalator: 0}};

const TOP_KEYS = ['notes', 'test_tagging', 'components', 'full', 'retries', 'models', 'parallel', 'mcp', 'skills'];
const COMPONENT_KEYS = ['paths', 'tests', 'depends_on', 'models', 'notes', 'test_tagging', 'story', 'component'];
const STEP_KEYS = ['name', 'cmd', 'windows', 'macos', 'timeout_minutes'];
const COMMAND_KEYS = ['cmd', 'windows', 'macos'];
const PLACEHOLDERS = ['id', 'id_safe'];
const MAX_LISTED_FILES = 20;

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStringList = (v) => Array.isArray(v) && v.every((s) => typeof s === 'string' && s !== '');

// Why a config or story path is not usable, or null when it is fine.
function pathProblem(p) {
    if (typeof p !== 'string' || p.trim() === '') return 'is empty or not text';
    if (p.includes('\\')) return 'uses "\\"; paths use "/" on every platform';
    if (p.startsWith('/') || /^[A-Za-z]:/.test(p)) return 'is absolute; paths are relative to the repository root';
    if (p.split('/').includes('..')) return 'contains ".."';
    try {
        matchGlob(p, '');
    } catch (err) {
        return err.message.replace(/^Unsupported pattern "[^"]*": /, 'uses an unsupported pattern: ');
    }
    return null;
}

function validateConfig(data, opts = {}) {
    const trackedFiles = opts.trackedFiles === undefined ? null : opts.trackedFiles;
    const fileExists = opts.fileExists || null;
    const models = opts.models || modelsLib.loadModels();
    const errors = [];
    const warnings = [];
    const error = (code, message, where) => errors.push({code, message, where});
    const warn = (code, message, where) => warnings.push({code, message, where});

    if (!isMap(data)) {
        error('not-a-map', 'bobbin.yaml must be a map of settings (components, full, retries, models, parallel, ...)', CONFIG_FILE);
        return {ok: false, errors, warnings, config: null};
    }

    for (const key of Object.keys(data)) {
        if (!TOP_KEYS.includes(key)) warn('unknown-key', `Unknown setting "${key}" in bobbin.yaml (typo?); it is ignored`, key);
    }

    const config = {};

    // --- notes and test_tagging -----------------------------------------------------------
    function checkNote(value, where) {
        if (value === undefined || value === null) return undefined;
        if (typeof value === 'string') return value;
        if (isMap(value) && Object.keys(value).length === 1 && typeof value.file === 'string') {
            const problem = pathProblem(value.file);
            if (problem) error('bad-notes', `${where}: file "${value.file}" ${problem}`, where);
            else if (fileExists && !fileExists(value.file)) {
                error('missing-notes-file', `${where} points to "${value.file}", which does not exist`, where);
            }
            return {file: value.file};
        }
        if (isMap(value) && Object.keys(value).some((k) => ROLES.includes(k)) && where.startsWith('components.')) {
            error('bad-notes', `${where}: roles work only at the top level; a component's notes are text or a pointer { file: <path> }`, where);
            return undefined;
        }
        error('bad-notes', `${where} must be text or a pointer { file: <path> }`, where);
        return undefined;
    }

    const ROLES = ['overall', 'worker', 'conductor'];

    // Top-level notes: text, a pointer, or a map of roles (overall, worker, conductor).
    function checkTopNotes(value) {
        if (!isMap(value) || 'file' in value && Object.keys(value).length === 1) {
            return {overall: checkNote(value, 'notes'), worker: undefined, conductor: undefined};
        }
        const keys = Object.keys(value);
        if (keys.length === 0) {
            error('bad-notes', 'notes is an empty map; write text, { file: <path> } or roles (overall, worker, conductor)', 'notes');
            return {};
        }
        if (keys.includes('file')) {
            error('bad-notes', 'notes mixes "file" with roles; put "file" under the role, for example notes: { worker: { file: <path> } }', 'notes');
            return {};
        }
        const out = {};
        for (const key of keys) {
            if (!ROLES.includes(key)) {
                error('bad-notes', `notes.${key}: "${key}" is not a notes role; use overall, worker or conductor`, `notes.${key}`);
                continue;
            }
            out[key] = checkNote(value[key], `notes.${key}`);
        }
        return out;
    }

    const top = checkTopNotes(data.notes);
    config.notes = top.overall;
    config.roleNotes = {worker: top.worker, conductor: top.conductor};
    config.test_tagging = checkNote(data.test_tagging, 'test_tagging');

    // --- limits -----------------------------------------------------------------------------
    for (const group of ['retries', 'parallel']) {
        const given = data[group];
        config[group] = {...DEFAULTS[group]};
        if (given === undefined || given === null) continue;
        if (!isMap(given)) {
            error('bad-limit', `${group} must be a map such as ${JSON.stringify(DEFAULTS[group])}`, group);
            continue;
        }
        for (const [key, value] of Object.entries(given)) {
            const where = `${group}.${key}`;
            if (!(key in DEFAULTS[group])) {
                warn('unknown-key', `Unknown setting "${where}" (typo?); it is ignored`, where);
                continue;
            }
            const min = (LIMIT_MIN[group] && LIMIT_MIN[group][key]) ?? 1;
            if (!Number.isInteger(value) || value < min) {
                error('bad-limit', `${where} must be a whole number of at least ${min}, not ${JSON.stringify(value)}`, where);
                continue;
            }
            config[group][key] = value;
        }
    }

    // --- mcp ----------------------------------------------------------------------------------
    config.mcp = [];
    if (data.mcp !== undefined && data.mcp !== null) {
        const form = 'mcp must be a list such as [context7, github/get_file_contents]';
        if (!Array.isArray(data.mcp)) {
            error('bad-mcp', `${form}, not ${JSON.stringify(data.mcp)}`, 'mcp');
        } else {
            data.mcp.forEach((entry, i) => {
                const where = `mcp[${i}]`;
                if (typeof entry !== 'string' || entry.trim() === '') {
                    error('bad-mcp', `${where} must be non-empty text such as "context7" or "github/get_file_contents"`, where);
                    return;
                }
                if (entry.startsWith('mcp__')) {
                    const [server, ...rest] = entry.slice(5).split('__');
                    const short = rest.length ? `${server}/${rest.join('__')}` : server;
                    error('bad-mcp', `${where}: "${entry}" is a full tool name; write "${short}" instead`, where);
                    return;
                }
                const parts = entry.split('/');
                if (parts.length > 2) {
                    error('bad-mcp', `${where}: "${entry}" has more than one "/"; use "<server>" or "<server>/<tool>"`, where);
                } else if (parts.some((p) => p === '')) {
                    error('bad-mcp', `${where}: "${entry}" has an empty server or tool part; use "<server>" or "<server>/<tool>"`, where);
                } else if (parts.some((p) => !/^[A-Za-z0-9_.-]+$/.test(p))) {
                    error('bad-mcp', `${where}: "${entry}" may only use letters, digits, "-", "_" and "."`, where);
                } else {
                    config.mcp.push({server: parts[0], tool: parts.length === 2 ? parts[1] : null});
                }
            });
        }
    }

    // --- skills -------------------------------------------------------------------------------
    config.skills = {worker: null, planning: null};
    if (data.skills !== undefined && data.skills !== null) {
        const given = data.skills;
        if (Array.isArray(given)) {
            error('bad-skills', 'skills must be a map; write "skills: { worker: [' + given.join(', ') + '] }"', 'skills');
        } else if (!isMap(given)) {
            error('bad-skills', `skills must be a map such as { worker: [db-migration], planning: [...] }, not ${JSON.stringify(given)}`, 'skills');
        } else {
            for (const [key, list] of Object.entries(given)) {
                const where = `skills.${key}`;
                if (key !== 'worker' && key !== 'planning') {
                    error('bad-skills', `${where}: "${key}" is not a skills list; use worker or planning`, where);
                    continue;
                }
                if (list === undefined || list === null) {
                    error('bad-skills', `${where} has no value; write "${key}: []" for no skills, or remove the key for no limit`, where);
                    continue;
                }
                if (!Array.isArray(list)) {
                    error('bad-skills', `${where} must be a list such as [db-migration, my-plugin:api-style]`, where);
                    continue;
                }
                config.skills[key] = [];
                list.forEach((entry, i) => {
                    const at = `${where}[${i}]`;
                    if (typeof entry !== 'string' || entry.trim() === '') {
                        error('bad-skills', `${at} must be non-empty text such as "db-migration"`, at);
                    } else if (entry.startsWith('/')) {
                        error('bad-skills', `${at}: "${entry}" is the slash-command form; write "${entry.replace(/^\/+/, '')}"`, at);
                    } else if (!/^[A-Za-z0-9_.:/-]+$/.test(entry)) {
                        error('bad-skills', `${at}: "${entry}" may only use letters, digits, "-", "_", ".", ":" and "/"`, at);
                    } else if (skillsLib.isBobbinSkill(entry)) {
                        error('bad-skills', `${at}: "${entry}" is a Bobbin skill; Bobbin skills cannot be listed`, at);
                    } else config.skills[key].push(entry);
                });
            }
        }
    }

    // --- models -----------------------------------------------------------------------------
    function checkModels(given, where) {
        const out = {};
        if (given === undefined || given === null) return out;
        if (!isMap(given)) {
            error('bad-models', `${where} must be a map with worker, escalator and/or fixer`, where);
            return out;
        }
        for (const [role, alias] of Object.entries(given)) {
            if (!(role in DEFAULTS.models)) {
                error('unknown-model-role', `${where}: "${role}" is not a model role; use worker, escalator or fixer`, `${where}.${role}`);
                continue;
            }
            if (typeof alias !== 'string' || !modelsLib.isKnown(alias, models)) {
                const known = modelsLib.aliases(models).join(', ');
                error('unknown-model', `${where}.${role}: "${alias}" is not a known model alias (known: ${known})`, `${where}.${role}`);
                continue;
            }
            out[role] = alias;
        }
        return out;
    }

    function checkEscalator(effective, where, label) {
        const w = modelsLib.rank(effective.worker, models);
        const e = modelsLib.rank(effective.escalator, models);
        if (w >= 0 && e >= 0 && e <= w) {
            warn(
                'weak-escalator',
                `${label}: escalator "${effective.escalator}" is not stronger than worker "${effective.worker}", so escalation only retries with the same or a weaker model`,
                where,
            );
        }
    }

    config.models = {...DEFAULTS.models, ...checkModels(data.models, 'models')};
    checkEscalator(config.models, 'models', 'Top-level models');

    // --- steps ------------------------------------------------------------------------------
    function checkSteps(list, where, tier) {
        if (list === undefined || list === null) return [];
        if (!Array.isArray(list)) {
            error('bad-steps', `${where} must be a list of steps`, where);
            return [];
        }
        return list.map((step, i) => {
            const at = `${where}[${i}]`;
            if (!isMap(step)) {
                error('bad-step', `${at} must be a map with name and cmd`, at);
                return null;
            }
            const label = typeof step.name === 'string' && step.name ? `${at} (${step.name})` : at;
            for (const key of Object.keys(step)) {
                if (!STEP_KEYS.includes(key)) warn('unknown-key', `${label}: unknown key "${key}" (typo?); it is ignored`, at);
            }
            if (typeof step.name !== 'string' || step.name.trim() === '') error('step-name', `${at} needs a name`, at);
            for (const key of COMMAND_KEYS) {
                const value = step[key];
                if (value === undefined && key !== 'cmd') continue;
                if (typeof value === 'string') {
                    error('shell-string', `${label}: ${key} must be an argument array, not a string (for example ["npm", "test"])`, at);
                } else if (!isStringList(value) || value.length === 0) {
                    error('bad-cmd', `${label}: ${key} must be a non-empty argument array of strings`, at);
                } else {
                    for (const arg of value) {
                        for (const m of arg.matchAll(/\{([^{}]*)\}/g)) {
                            if (!PLACEHOLDERS.includes(m[1])) {
                                error('unknown-placeholder', `${label}: unknown placeholder "{${m[1]}}"; only {id} and {id_safe} are allowed`, at);
                            } else if (tier !== 'story') {
                                warn('id-outside-story', `${label}: "{${m[1]}}" is only substituted in story steps`, at);
                            }
                        }
                    }
                }
            }
            let timeout = DEFAULT_TIMEOUT_MINUTES;
            if (step.timeout_minutes !== undefined) {
                if (typeof step.timeout_minutes !== 'number' || !(step.timeout_minutes > 0)) {
                    error('bad-timeout', `${label}: timeout_minutes must be a positive number`, at);
                } else timeout = step.timeout_minutes;
            }
            return {...step, timeout_minutes: timeout};
        }).filter(Boolean);
    }

    // --- components -------------------------------------------------------------------------
    config.components = {};
    const comps = data.components;
    if (!isMap(comps) || Object.keys(comps).length === 0) {
        error('no-components', 'bobbin.yaml needs a "components" map with at least one component', 'components');
    } else {
        const names = Object.keys(comps);
        for (const name of names) {
            const c = comps[name];
            const where = `components.${name}`;
            if (!isMap(c)) {
                error('bad-component', `Component "${name}" must be a map with at least "paths"`, where);
                continue;
            }
            for (const key of Object.keys(c)) {
                if (key === 'mcp') {
                    warn('component-mcp', `Component "${name}": mcp is a top-level setting for all workers; the component's list is ignored`, `${where}.mcp`);
                } else if (key === 'skills') {
                    warn('component-skills', `Component "${name}": skills is a top-level setting for all workers; the component's list is ignored`, `${where}.skills`);
                } else if (!COMPONENT_KEYS.includes(key)) warn('unknown-key', `Component "${name}": unknown key "${key}" (typo?); it is ignored`, where);
            }
            const out = {paths: [], tests: [], noTests: false, depends_on: []};
            if (!isStringList(c.paths) || c.paths.length === 0) {
                error('component-paths', `Component "${name}" needs "paths": a list of globs`, `${where}.paths`);
            } else out.paths = c.paths;
            // tests: a non-empty glob list, or "none" for a component without tests of its own
            if (c.tests === 'none') {
                out.noTests = true;
            } else if (c.tests === undefined || c.tests === null || (Array.isArray(c.tests) && c.tests.length === 0)) {
                error('missing-tests', `Component "${name}" needs "tests": a list of test globs, or "none" if it has no tests (docs, config)`, `${where}.tests`);
            } else if (!isStringList(c.tests)) {
                error('bad-tests', `Component "${name}": tests must be a list of globs, or "none"`, `${where}.tests`);
            } else out.tests = c.tests;
            if (c.depends_on !== undefined && c.depends_on !== null) {
                if (!isStringList(c.depends_on)) error('bad-depends-on', `Component "${name}": depends_on must be a list of names or globs`, `${where}.depends_on`);
                else out.depends_on = c.depends_on;
            }
            for (const p of [...out.paths, ...out.tests]) {
                const problem = pathProblem(p);
                if (problem) error('bad-path', `Component "${name}": path "${p}" ${problem}`, where);
            }
            for (const dep of out.depends_on) {
                if (!names.includes(dep)) {
                    error('unknown-dependency', `Component "${name}" depends on "${dep}", which is not a component`, `${where}.depends_on`);
                }
            }
            const own = checkModels(c.models, `${where}.models`);
            out.models = {...config.models, ...own};
            if (Object.keys(own).length) checkEscalator(out.models, `${where}.models`, `Component "${name}"`);
            out.notes = checkNote(c.notes, `${where}.notes`);
            out.test_tagging = checkNote(c.test_tagging, `${where}.test_tagging`);
            out.story = checkSteps(c.story, `${where}.story`, 'story');
            out.component = checkSteps(c.component, `${where}.component`, 'component');
            config.components[name] = out;
        }

        const valid = Object.keys(config.components);
        const cycle = findCycle(valid, (n) => config.components[n].depends_on);
        if (cycle) {
            error('dependency-cycle', `Components depend on each other in a cycle: ${cycle.join(' -> ')}`, 'components');
        }

        if (Array.isArray(trackedFiles)) {
            const globs = valid.flatMap((n) => config.components[n].paths).filter((p) => !pathProblem(p));
            const unowned = trackedFiles.filter((f) => !globs.some((g) => matchGlob(g, f)));
            if (unowned.length) {
                const shown = unowned.slice(0, MAX_LISTED_FILES).map((f) => `  ${f}`).join('\n');
                const more = unowned.length > MAX_LISTED_FILES ? `\n  ... and ${unowned.length - MAX_LISTED_FILES} more` : '';
                error(
                    'unowned-file',
                    `${unowned.length} tracked file(s) belong to no component; add them to a component's paths:\n${shown}${more}`,
                    'components',
                );
            }
        }
    }

    config.full = checkSteps(data.full, 'full', 'full');

    return {ok: errors.length === 0, errors, warnings, config};
}

function listTrackedFiles(repoRoot) {
    const out = execFileSync('git', ['ls-files', '-z'], {
        cwd: repoRoot,
        encoding: 'utf8',
        maxBuffer: 256 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    return out.split('\0').filter(Boolean);
}

// Loads and validates bobbin.yaml in a repository.
function checkConfig(repoRoot, opts = {}) {
    const fail = (code, message) => ({
        ok: false,
        errors: [{code, message, where: CONFIG_FILE}],
        warnings: [],
        config: null
    });
    const loaded = loadConfig(repoRoot);
    if (loaded.status === 'missing') {
        return fail('config-missing', `${CONFIG_FILE} not found in ${repoRoot}; run /bobbin:setup to create it`);
    }
    if (loaded.status === 'invalid') {
        const at = loaded.line ? ` line ${loaded.line}` : '';
        return fail('config-invalid', `${CONFIG_FILE}${at}: ${loaded.message}`);
    }
    let trackedFiles;
    try {
        trackedFiles = listTrackedFiles(repoRoot);
    } catch (err) {
        const detail = (err.stderr && String(err.stderr).trim()) || err.message;
        return fail('git-failed', `Could not list tracked files with "git ls-files": ${detail}`);
    }
    return validateConfig(loaded.data, {
        trackedFiles,
        fileExists: (rel) => fs.existsSync(path.join(repoRoot, rel)),
        models: opts.models,
    });
}

module.exports = {DEFAULTS, DEFAULT_TIMEOUT_MINUTES, pathProblem, validateConfig, listTrackedFiles, checkConfig};
