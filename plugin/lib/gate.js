'use strict';
// verify-gate logic (SubagentStop). `decide(input, deps)` returns { allow: true } or
// { block: true, reason }. All I/O goes through `deps`, so tests can replace any part of it;
// `defaultDeps()` uses the real repository. Behavior: openspec/specs/verify-gate/spec.md.

const fs = require('fs');
const path = require('path');
const {isWorker} = require('./input.js');
const {loadConfig} = require('./config.js');
const {validateConfig, DEFAULTS} = require('./validate-config.js');
const {ensureBobbinDir, DIR} = require('./bobbin-dir.js');
const {matchGlob} = require('./glob.js');
const gitLib = require('./git.js');
const {safeId, marker} = require('./gate-marker.js');
const steps = require('./steps.js');

const RESULTS = ['done', 'blocked', 'failed'];
const FIX_STORY = /\.fix-\d+$/;
const FORMAT = 'End your final message with the result block, each on its own line:\nSTORY: <story-id>\nRESULT: done | blocked | failed\nREASON: <short reason>';

// Reads the last STORY:, RESULT: and REASON: lines of a message.
function parseResult(message) {
  const out = {story: null, result: null, reason: null};
  for (const raw of String(message || '').split(/\r?\n/)) {
    const m = /^\s*[*_`>]*\s*(STORY|RESULT|REASON)\s*[*_`]*\s*:\s*(.*?)\s*[*_`]*\s*$/i.exec(raw);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].replace(/^[*_`\s]+|[*_`\s]+$/g, '');
    if (!value) continue;
    if (key === 'story') out.story = value;
    else if (key === 'result') out.result = (value.toLowerCase().match(/[a-z]+/) || [null])[0];
    else out.reason = value;
  }
  return out;
}

// --- failure counter in <main>/.bobbin/gate/<agent_id>.json -------------------------------

function counterFile(main, agentId) {
  return path.join(main, DIR, 'gate', `${safeId(agentId)}.json`);
}

function readCounter(main, agentId) {
  try {
    const data = JSON.parse(fs.readFileSync(counterFile(main, agentId), 'utf8'));
    return {
      failures: Number(data.failures) || 0,
      exhausted: Boolean(data.exhausted),
      story: data.story || null,
      last: data.last || null
    };
  } catch {
    return {failures: 0, exhausted: false, story: null, last: null};
  }
}

function writeCounter(main, agentId, counter) {
  ensureBobbinDir(main, 'gate');
  fs.writeFileSync(counterFile(main, agentId), JSON.stringify(counter, null, 2) + '\n');
}

function clearCounter(main, agentId) {
  fs.rmSync(counterFile(main, agentId), {force: true});
}

// --- configuration --------------------------------------------------------------------------

// Loads and validates the main checkout's bobbin.yaml without the ownership check.
function loadGateConfig(main) {
  const loaded = loadConfig(main);
  if (loaded.status === 'missing') return {ok: false, message: `bobbin.yaml not found in ${main}; run /bobbin:setup`};
  if (loaded.status === 'invalid') {
    return {ok: false, message: `bobbin.yaml${loaded.line ? ` line ${loaded.line}` : ''}: ${loaded.message}`};
  }
  const r = validateConfig(loaded.data, {
    trackedFiles: null,
    fileExists: (rel) => fs.existsSync(path.join(main, rel)),
  });
  if (!r.ok) return {
    ok: false,
    message: `bobbin.yaml is invalid:\n${r.errors.slice(0, 5).map((e) => `- ${e.message}`).join('\n')}`
  };
  return {ok: true, config: r.config};
}

function defaultDeps() {
  return {
    mainCheckout: gitLib.mainCheckout,
    readCounter,
    writeCounter,
    clearCounter,
    loadConfig: loadGateConfig,
    exists: (p) => fs.existsSync(p),
    changedFiles: gitLib.changedFiles,
    addedLines: gitLib.addedLines,
    runSteps: steps.runSteps,
    platform: process.platform,
  };
}

const escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The change tag: the change name or its safe form directly after `@`, a quote or `mark.`, and not
// followed by a letter, digit, `_`, `-` or `.`.
function tagPattern(change) {
  const names = [...new Set([change, steps.idSafe(change)])].map(escapeRegExp).join('|');
  return new RegExp(`(?:@|["'\`]|mark\\.)(?:${names})(?![A-Za-z0-9_.-])`);
}

// True when `globs` is empty, every changed file is prose (`.md`, any letter case), or some changed
// file matching a glob has an added line (from `addedLines(file)`) that carries the change tag.
function hasTaggedTest({files, globs, change, addedLines}) {
  if (!globs || globs.length === 0) return true;
  if (files.every((f) => /\.md$/i.test(f))) return true;
  const tag = tagPattern(change);
  return files.some((f) => {
    if (!globs.some((g) => matchGlob(g, f))) return false;
    return addedLines(f).some((line) => tag.test(line));
  });
}

function untaggedMessage(change, id, globs) {
  return `no tagged tests for ${change} (story ${id}): no line added to ${globs.join(', ')} carries "${change}" or "${steps.idSafe(change)}"`;
}

// --- the decision ---------------------------------------------------------------------------

async function decide(input, overrides = {}) {
  if (!isWorker(input)) return {allow: true};
  const deps = {...defaultDeps(), ...overrides};
  const agentId = input.agent_id;

  let main;
  try {
    main = deps.mainCheckout(input.cwd || process.cwd());
  } catch (err) {
    return {block: true, reason: `verify-gate could not find the repository from ${input.cwd}: ${err.message}`};
  }

  const counter = deps.readCounter(main, agentId);
  if (counter.exhausted) return {allow: true};

  const parsed = parseResult(input.last_assistant_message);
  const cfg = deps.loadConfig(main);
  const budget = cfg.ok ? cfg.config.retries.max_failed_verifications : DEFAULTS.retries.max_failed_verifications;

  const fail = (reason) => {
    const failures = counter.failures + 1;
    const exhausted = failures >= budget;
    deps.writeCounter(main, agentId, {failures, exhausted, story: parsed.story, last: reason});
    const line = marker(agentId, failures);
    if (exhausted) {
      return {
        block: true,
        reason: `verify-gate: the failed-verification budget (${budget}) is used up. Stop working and finish with RESULT: failed, naming the last failing check in REASON.\n${line}\nLast failing check:\n${reason}`,
      };
    }
    return {block: true, reason: `verify-gate (failed check ${failures} of ${budget}):\n${line}\n${reason}`};
  };

  if (!parsed.story) return fail(`Your final message has no STORY: line.\n${FORMAT}`);
  if (!RESULTS.includes(parsed.result)) return fail(`Your final message has no valid RESULT: line.\n${FORMAT}`);
  if (parsed.result !== 'done') return {allow: true};

  const id = parsed.story;
  if (!cfg.ok) return fail(cfg.message);
  const config = cfg.config;

  const worktree = path.join(main, DIR, 'worktrees', id);
  if (!deps.exists(worktree)) {
    return fail(`No worktree for story ${id} at ${worktree}. Check the STORY: line; it must be the story ID the conductor gave you.`);
  }

  let files;
  try {
    files = deps.changedFiles(worktree);
  } catch (err) {
    return fail(`Could not list the changes in ${worktree}: ${err.message}`);
  }
  if (files.length === 0) {
    return fail(`No changed files were found in ${worktree}. If there is nothing to change, finish with RESULT: blocked and say why.`);
  }

  const isFix = FIX_STORY.test(id);
  const tier = isFix ? 'component' : 'story';
  const selected = steps.selectComponents(config, files).map((name) => [name, config.components[name]]);
  const stepList = selected.flatMap(([, c]) => c[tier] || []);
  const testGlobs = selected.flatMap(([, c]) => c.tests || []);

  if (stepList.length === 0 && (isFix || testGlobs.length === 0)) {
    deps.clearCounter(main, agentId);
    return {allow: true};
  }

  const run = await deps.runSteps(stepList, {cwd: worktree, id, platform: deps.platform});
  if (!run.ok) {
    const f = run.failed;
    const what = f.timedOut ? 'timed out' : f.code === null ? 'could not run' : `failed (exit ${f.code})`;
    return fail(`${tier} step "${f.name}" ${what} for ${id}. Output tail:\n${f.tail}\nFix the problem and finish again with the same result block.`);
  }

  // Zero-test guard. Owning components with `tests: none` contribute no globs; when none of
  // them has globs there is nothing to tag, and the story steps alone decide.
  if (!isFix && testGlobs.length) {
    const change = steps.changeOf(id);
    const tagged = hasTaggedTest({files, globs: testGlobs, change, addedLines: (f) => deps.addedLines(worktree, f)});
    if (!tagged) {
      return fail(`${untaggedMessage(change, id, testGlobs)}. Tag the tests you add or change as the test-tagging instruction says.`);
    }
  }

  deps.clearCounter(main, agentId);
  return {allow: true};
}

module.exports = {
  parseResult,
  counterFile,
  readCounter,
  writeCounter,
  clearCounter,
  loadGateConfig,
  decide,
  hasTaggedTest,
  untaggedMessage,
  defaultDeps,
  FIX_STORY
};
