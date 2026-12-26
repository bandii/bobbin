'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const gate = require('../../plugin/lib/gate.js');
const {validateConfig} = require('../../plugin/lib/validate-config.js');

const {parseResult, decide} = gate;
const WORKER = 'bobbin:bobbin-worker';
const MAIN = '/main';

function configOf(data) {
  const r = validateConfig(data, {trackedFiles: null});
  assert.deepEqual(r.errors, []);
  return r.config;
}

const BASE = {
  components: {
    core: {
      paths: ['src/**', 'test/**'],
      tests: ['test/**'],
      story: [{name: 'test', cmd: ['run', '{id}']}],
      component: [{name: 'all', cmd: ['run-all']}],
    },
    docs: {paths: ['docs/**', '*'], tests: 'none'},
  },
  retries: {max_failed_verifications: 3},
};

// A stubbed world: files changed in the worktree, their contents, step outcomes, counters.
function world(opts = {}) {
  const counters = new Map();
  const calls = {steps: [], loadConfig: []};
  const files = opts.files || {'src/a.js': 'code', 'test/a.test.js': "test('@demo works')"};
  const deps = {
    mainCheckout: () => MAIN,
    readCounter: (main, id) => ({failures: 0, exhausted: false, ...(counters.get(id) || {})}),
    writeCounter: (main, id, c) => counters.set(id, c),
    clearCounter: (main, id) => counters.delete(id),
    loadConfig: (main) => {
      calls.loadConfig.push(main);
      return opts.configError ? {ok: false, message: opts.configError} : {
        ok: true,
        config: configOf(opts.config || BASE)
      };
    },
    exists: (p) => opts.worktreeMissing !== true && p.replace(/\\/g, '/').startsWith(`${MAIN}/.bobbin/worktrees/`),
    changedFiles: () => Object.keys(files),
    addedLines: (wt, f) => (files[f] || '').split('\n'),
    runSteps: async (list, o) => {
      calls.steps.push({names: list.map((s) => s.name), id: o.id, cwd: o.cwd});
      const fail = opts.failStep && list.find((s) => s.name === opts.failStep);
      if (fail) return {
        ok: false,
        failed: {name: fail.name, code: 1, timedOut: false, tail: 'AssertionError: boom'},
        results: []
      };
      if (opts.timeout) return {
        ok: false,
        failed: {name: list[0].name, code: null, timedOut: true, tail: '(timed out after 10 minute(s))'},
        results: []
      };
      return {ok: true, failed: null, results: []};
    },
  };
  return {deps, counters, calls};
}

const stop = (message, extra = {}) => ({
  hook_event_name: 'SubagentStop', cwd: 'C:\\main', agent_id: 'agent-1', agent_type: WORKER,
  last_assistant_message: message, ...extra,
});
const done = (id = 'demo.parser') => stop(`Implemented.\nSTORY: ${id}\nRESULT: done\nREASON: tests pass`);

// --- 3.1 result block and counter -----------------------------------------------------------

test('@hooks parseResult reads the last STORY/RESULT/REASON lines, case-insensitive', () => {
  assert.deepEqual(parseResult('STORY: a.b\nRESULT: failed\nlater\nSTORY: a.c\nresult: Done.\nREASON: ok'), {
    story: 'a.c', result: 'done', reason: 'ok',
  });
  assert.deepEqual(parseResult('**STORY:** `x.y`\n**RESULT:** blocked'), {
    story: 'x.y',
    result: 'blocked',
    reason: null
  });
  assert.equal(parseResult('RESULT: done').story, null);
  assert.equal(parseResult(undefined).result, null);
});

test('@hooks the counter file counts, marks exhausted and is removed by clearCounter', (t) => {
  const main = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-gate-'));
  t.after(() => fs.rmSync(main, {recursive: true, force: true}));
  assert.deepEqual(gate.readCounter(main, 'a/1'), {failures: 0, exhausted: false, story: null, last: null});
  gate.writeCounter(main, 'a/1', {failures: 2, exhausted: true, story: 's', last: 'x'});
  assert.equal(fs.readFileSync(path.join(main, '.bobbin', '.gitignore'), 'utf8'), '*\n');
  assert.ok(fs.existsSync(path.join(main, '.bobbin', 'gate', 'a_1.json')));
  assert.deepEqual(gate.readCounter(main, 'a/1'), {failures: 2, exhausted: true, story: 's', last: 'x'});
  gate.clearCounter(main, 'a/1');
  assert.equal(fs.existsSync(gate.counterFile(main, 'a/1')), false);
});

// --- 3.2 the decision -------------------------------------------------------------------------

test('@hooks main session and other agents are allowed without effect', async () => {
  const w = world();
  assert.deepEqual(await decide(stop('bye', {agent_type: undefined, agent_id: undefined}), w.deps), {allow: true});
  assert.deepEqual(await decide(stop('bye', {agent_type: 'other:agent'}), w.deps), {allow: true});
  assert.equal(w.calls.steps.length, 0);
});

test('@hooks a missing STORY line blocks with the format and counts', async () => {
  const w = world();
  const r = await decide(stop('RESULT: done'), w.deps);
  assert.equal(r.block, true);
  assert.match(r.reason, /no STORY: line/);
  assert.match(r.reason, /STORY: <story-id>/);
  assert.equal(w.counters.get('agent-1').failures, 1);
});

test('@hooks blocked and failed results finish without running tests', async () => {
  const w = world();
  assert.deepEqual(await decide(stop('STORY: demo.parser\nRESULT: blocked\nREASON: need a decision'), w.deps), {allow: true});
  assert.deepEqual(await decide(stop('STORY: demo.parser\nRESULT: failed\nREASON: cannot'), w.deps), {allow: true});
  assert.equal(w.calls.steps.length, 0);
});

test('@hooks passing story steps in the worktree allow the finish', async () => {
  const w = world();
  assert.deepEqual(await decide(done(), w.deps), {allow: true});
  assert.deepEqual(w.calls.steps, [{
    names: ['test'],
    id: 'demo.parser',
    cwd: path.join(MAIN, '.bobbin', 'worktrees', 'demo.parser')
  }]);
});

test('@hooks a failing story step blocks with its name and output tail', async () => {
  const w = world({failStep: 'test'});
  const r = await decide(done(), w.deps);
  assert.equal(r.block, true);
  assert.match(r.reason, /story step "test" failed \(exit 1\) for demo\.parser/);
  assert.match(r.reason, /AssertionError: boom/);
});

test('@hooks a timed-out step blocks with "timed out"', async () => {
  const r = await decide(done(), world({timeout: true}).deps);
  assert.match(r.reason, /step "test" timed out/);
});

test('@hooks Worker edits bobbin.yaml: the config comes from the main checkout', async () => {
  const w = world();
  await decide(done(), w.deps);
  assert.deepEqual(w.calls.loadConfig, [MAIN]);
});

test('@hooks an invalid config blocks with the message and counts', async () => {
  const w = world({configError: 'bobbin.yaml line 3: bad indentation'});
  const r = await decide(done(), w.deps);
  assert.match(r.reason, /line 3: bad indentation/);
  assert.equal(w.counters.get('agent-1').failures, 1);
});

test('@hooks a missing worktree blocks', async () => {
  const r = await decide(done(), world({worktreeMissing: true}).deps);
  assert.match(r.reason, /No worktree for story demo\.parser/);
});

test('@epic-test-tags @hooks Filter matched nothing: green steps without a tagged test block', async () => {
  const w = world({files: {'src/a.js': 'code', 'test/a.test.js': "test('untagged')"}});
  const r = await decide(done(), w.deps);
  assert.match(r.reason, /no tagged tests for demo \(story demo\.parser\)/);
  assert.match(r.reason, /no line added to test\/\*\* carries "demo" or "demo"/);
});

test('@epic-test-tags @hooks pytest-style tag: mark.<change_safe> in an added line satisfies the guard', async () => {
  const w = world({files: {'test/test_upload.py': '@pytest.mark.add_upload\ndef test_parser_limit(): pass'}});
  assert.deepEqual(await decide(done('add-upload.parser'), w.deps), {allow: true});
});

test('@epic-test-tags @hooks a tag in an added line passes', async () => {
  const w = world({files: {'test/a.test.js': "test('@add-upload parses a header', () => {});"}});
  assert.deepEqual(await decide(done('add-upload.parser'), w.deps), {allow: true});
});

test('@epic-test-tags @hooks a tag only in old lines blocks (no added line carries it)', async () => {
  const w = world({files: {'test/a.test.js': 'const x = 1;'}});
  const r = await decide(done('add-upload.limits'), w.deps);
  assert.match(r.reason, /no tagged tests for add-upload \(story add-upload\.limits\)/);
});

test('@epic-test-tags @hooks the story-ID form and a longer change name do not count', async () => {
  for (const line of ["test('@add-upload.parser parses', () => {});", "test('@add-upload-v2 parses', () => {});"]) {
    const w = world({files: {'test/a.test.js': line}});
    const r = await decide(done('add-upload.parser'), w.deps);
    assert.match(r.reason, /no tagged tests for add-upload \(story add-upload\.parser\)/);
  }
});

test('@epic-test-tags @hooks the gate asks for the added lines of the worktree', async () => {
  const w = world();
  const seen = [];
  const deps = {
    ...w.deps, addedLines: (wt, f) => {
      seen.push([wt, f]);
      return ["test('@demo x')"];
    }
  };
  assert.deepEqual(await decide(done(), deps), {allow: true});
  assert.deepEqual(seen, [[path.join(MAIN, '.bobbin', 'worktrees', 'demo.parser'), 'test/a.test.js']]);
});

test('@hooks Fix story: component steps run and no tagged test is needed', async () => {
  const w = world({files: {'src/a.js': 'fixed'}});
  assert.deepEqual(await decide(done('demo.fix-2'), w.deps), {allow: true});
  assert.deepEqual(w.calls.steps[0].names, ['all']);
});

test('@hooks Docs-only story passes without checks', async () => {
  const w = world({files: {'docs/guide.md': 'text', 'README.md': 'x'}});
  assert.deepEqual(await decide(done(), w.deps), {allow: true});
  assert.equal(w.calls.steps.length, 0);
});

test('@hooks Nothing changed blocks and suggests RESULT: blocked', async () => {
  const r = await decide(done(), world({files: {}}).deps);
  assert.match(r.reason, /No changed files/);
  assert.match(r.reason, /RESULT: blocked/);
});

test('@hooks Retry stop counts again regardless of stop_hook_active, then the budget gives the final instruction', async () => {
  const w = world({failStep: 'test'});
  const first = await decide(done(), w.deps);
  assert.match(first.reason, /failed check 1 of 3/);
  const second = await decide({...done(), stop_hook_active: true}, w.deps);
  assert.match(second.reason, /failed check 2 of 3/);
  const third = await decide({...done(), stop_hook_active: true}, w.deps);
  assert.match(third.reason, /finish with RESULT: failed/);
  assert.match(third.reason, /step "test"/);
  assert.equal(w.counters.get('agent-1').exhausted, true);
  // Stop after the final instruction: allowed, and the counter stays marked as used up.
  assert.deepEqual(await decide(stop('STORY: demo.parser\nRESULT: failed\nREASON: test'), w.deps), {allow: true});
  assert.deepEqual(await decide(done(), w.deps), {allow: true});
  assert.equal(w.counters.get('agent-1').exhausted, true);
});

test('@hooks Pass after failures removes the counter', async () => {
  const w = world({failStep: 'test'});
  await decide(done(), w.deps);
  assert.equal(w.counters.get('agent-1').failures, 1);
  const green = world();
  const deps = {
    ...green.deps,
    readCounter: w.deps.readCounter,
    writeCounter: w.deps.writeCounter,
    clearCounter: w.deps.clearCounter
  };
  assert.deepEqual(await decide(done(), deps), {allow: true});
  assert.equal(w.counters.has('agent-1'), false);
});

// --- gate-block-marker ------------------------------------------------------------------------

test('@gate-block-marker every counted block carries its failure number', async () => {
  const w = world({failStep: 'test'});
  for (const n of [1, 2, 3]) {
    const r = await decide(done(), w.deps);
    const lines = r.reason.split('\n');
    assert.equal(lines[1], `[bobbin-gate-block agent=agent-1 failure=${n}]`);
    assert.equal(r.reason.match(/bobbin-gate-block/g).length, 1);
    assert.match(r.reason, /story step "test" failed/);
    assert.match(lines[0], n === 3 ? /budget \(3\) is used up/ : new RegExp(`failed check ${n} of 3`));
  }
});

test('@gate-block-marker the count file keeps the plain reason', async () => {
  const w = world({failStep: 'test'});
  await decide(done(), w.deps);
  const {last} = w.counters.get('agent-1');
  assert.match(last, /^story step "test" failed/);
  assert.doesNotMatch(last, /bobbin-gate-block/);
});

// --- gate-and-tier-rules ----------------------------------------------------------------------

const MIXED = {
  components: {
    core: {
      paths: ['src/**', 'test/**'],
      tests: ['test/**'],
      story: [{name: 'test', cmd: ['run', '{id}']}],
    },
    api: {
      paths: ['api/**'],
      tests: ['api/test/**'],
      depends_on: ['core'],
      story: [{name: 'api-test', cmd: ['run-api', '{id}']}],
    },
    docs: {
      paths: ['docs/**', '*'],
      tests: 'none',
      story: [{name: 'links', cmd: ['check-links']}],
    },
  },
  retries: {max_failed_verifications: 3},
};

test('@gate-and-tier-rules Component without tests: story steps run, no tagged test needed', async () => {
  const w = world({config: MIXED, files: {'docs/guide.md': 'text'}});
  assert.deepEqual(await decide(done(), w.deps), {allow: true});
  assert.deepEqual(w.calls.steps[0].names, ['links']);
});

test('@gate-and-tier-rules Component without tests: a failing story step still blocks', async () => {
  const w = world({config: MIXED, files: {'docs/guide.md': 'text'}, failStep: 'links'});
  const r = await decide(done(), w.deps);
  assert.equal(r.block, true);
  assert.match(r.reason, /step "links"/);
});

test('@epic-test-tags @gate-and-tier-rules Mixed components: a tests: none part does not excuse the tested part', async () => {
  const w = world({config: MIXED, files: {'docs/guide.md': 'mentions @demo', 'src/a.js': 'code'}});
  const r = await decide(done(), w.deps);
  assert.equal(r.block, true);
  assert.match(r.reason, /no tagged tests for demo \(story demo\.parser\)/);
  assert.match(r.reason, /test\/\*\*/);
});

test('@gate-and-tier-rules Docs-only story: tests: none and no steps passes without checks', async () => {
  const w = world({files: {'docs/guide.md': 'text', 'README.md': 'x'}});
  assert.deepEqual(await decide(done(), w.deps), {allow: true});
  assert.equal(w.calls.steps.length, 0);
});

test('@epic-test-tags @gate-and-tier-rules Dependent component not run: only the owning component runs', async () => {
  const w = world({config: MIXED, files: {'src/a.js': 'code', 'test/a.test.js': "test('@demo x')"}});
  assert.deepEqual(await decide(done(), w.deps), {allow: true});
  assert.deepEqual(w.calls.steps[0].names, ['test']);
});

test('@gate-and-tier-rules Worker ignores the final instruction: exhausted counter allows done, file stays, no steps', async () => {
  const w = world();
  w.counters.set('agent-1', {failures: 3, exhausted: true, story: 'demo.parser', last: 'step "test" failed'});
  assert.deepEqual(await decide(done(), w.deps), {allow: true});
  assert.equal(w.calls.steps.length, 0);
  assert.equal(w.counters.get('agent-1').exhausted, true);
});

test('@gate-and-tier-rules Format problem counts toward the budget', async () => {
  const w = world();
  const r = await decide(stop('All done.\nRESULT: done'), w.deps);
  assert.match(r.reason, /no STORY: line/);
  assert.equal(w.counters.get('agent-1').failures, 1);
});

test('@hooks the budget comes from bobbin.yaml', async () => {
  const w = world({failStep: 'test', config: {...BASE, retries: {max_failed_verifications: 1}}});
  const r = await decide(done(), w.deps);
  assert.match(r.reason, /budget \(1\) is used up/);
});

// --- prose-only stories -----------------------------------------------------------------------

const PROSE = {
  components: {
    core: {
      paths: ['src/**', 'test/**', 'docs/**', '*'],
      tests: ['test/**'],
      story: [{name: 'test', cmd: ['run', '{id}']}],
    },
  },
  retries: {max_failed_verifications: 3},
};

test('@prose-needs-no-test a prose-only story passes without a tagged test after its steps run', async () => {
  const w = world({config: PROSE, files: {'README.md': 'text', 'docs/GUIDE.MD': 'text'}});
  assert.deepEqual(await decide(done(), w.deps), {allow: true});
  assert.deepEqual(w.calls.steps[0].names, ['test']);
});

test('@prose-needs-no-test a prose-only story with a failing step blocks', async () => {
  const w = world({config: PROSE, files: {'docs/guide.md': 'text'}, failStep: 'test'});
  const r = await decide(done(), w.deps);
  assert.equal(r.block, true);
  assert.match(r.reason, /story step "test" failed/);
  assert.match(r.reason, /AssertionError: boom/);
});

test('@prose-needs-no-test prose together with code and no tagged test blocks', async () => {
  const w = world({config: PROSE, files: {'README.md': 'text', 'src/a.js': 'code'}});
  const r = await decide(done(), w.deps);
  assert.equal(r.block, true);
  assert.match(r.reason, /no tagged tests for demo \(story demo\.parser\)/);
});

// --- hasTaggedTest ---

const {hasTaggedTest} = gate;
const tagArgs = (over) => ({
  files: ['src/a.js', 'test/a.test.js'],
  globs: ['test/**'],
  change: 'add-upload',
  addedLines: () => [],
  ...over,
});
const adds = (text) => (f) => (f === 'test/a.test.js' ? text.split('\n') : []);

test('@epic-test-tags @epic-execution an empty glob list passes', () => {
  assert.equal(hasTaggedTest(tagArgs({globs: []})), true);
});

test('@epic-test-tags @epic-execution an added line with the tag passes', () => {
  assert.equal(hasTaggedTest(tagArgs({addedLines: adds("test('@add-upload parses a header', () => {});")})), true);
});

test('@epic-test-tags @epic-execution quoted and marker forms pass', () => {
  for (const line of ['[Trait("epic", "add-upload")]', '@pytest.mark.add_upload', "describe('add-upload', () => {})"]) {
    assert.equal(hasTaggedTest(tagArgs({addedLines: adds(line)})), true, line);
  }
});

test('@epic-test-tags @epic-execution the story-ID form and a longer name do not count', () => {
  for (const line of ["test('@add-upload.parser x')", "test('@add-upload-v2 x')", "test('@add-upload_v2 x')", "test('@add-upload2 x')"]) {
    assert.equal(hasTaggedTest(tagArgs({addedLines: adds(line)})), false, line);
  }
});

test('@epic-test-tags @epic-execution a bare word of a one-word change does not count', () => {
  assert.equal(hasTaggedTest(tagArgs({
    change: 'report',
    addedLines: adds("test('@x report the reason', () => {})")
  })), false);
  assert.equal(hasTaggedTest(tagArgs({
    change: 'report',
    addedLines: adds("test('@report the reason', () => {})")
  })), true);
});

test('@epic-test-tags @epic-execution a changed non-test file with the tag fails', () => {
  const addedLines = (f) => (f === 'src/a.js' ? ['// @add-upload'] : ['untagged']);
  assert.equal(hasTaggedTest(tagArgs({addedLines})), false);
});

test('@epic-test-tags @epic-execution a deleted test file fails', () => {
  assert.equal(hasTaggedTest(tagArgs({files: ['test/a.test.js'], addedLines: () => []})), false);
});
