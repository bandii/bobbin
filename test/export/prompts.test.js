'use strict';
// Structure of the OpenCode prompts: inventory, frontmatter and references. Not their wording.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const EXPORT = path.join(ROOT, 'export', 'opencode');
const PLUGIN = path.join(ROOT, 'plugin');

// File -> the `name` in its frontmatter (commands take their name from the file).
const INVENTORY = {
  'agents/bobbin-worker.md': 'bobbin:bobbin-worker',
  'commands/go.md': null,
  'commands/report.md': null,
  'commands/run.md': null,
  'commands/setup.md': null,
  'skills/bobbin-scan/SKILL.md': 'bobbin:bobbin-scan',
  'skills/conductor/SKILL.md': 'bobbin:conductor',
  'skills/planning/SKILL.md': 'bobbin:planning',
};

function filesUnder(dir, prefix) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => (e.isDirectory()
    ? filesUnder(path.join(dir, e.name), `${prefix}${e.name}/`)
    : [`${prefix}${e.name}`]));
}

const read = (file) => fs.readFileSync(path.join(EXPORT, file), 'utf8').replace(/\r\n/g, '\n');

function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  assert.ok(m, 'frontmatter');
  return m[1];
}

const field = (head, key) => {
  const m = new RegExp(`^${key}: (.+)$`, 'm').exec(head);
  return m ? m[1] : null;
};

test('@add-opencode-support the export holds exactly the Bobbin prompts', () => {
  const found = ['agents', 'commands', 'skills'].flatMap((d) => filesUnder(path.join(EXPORT, d), `${d}/`));
  assert.deepStrictEqual(found.sort(), Object.keys(INVENTORY).sort());
});

test('@add-opencode-support the prompts match the Claude inventory', () => {
  const claude = ['agents', 'commands', 'skills'].flatMap((d) => filesUnder(path.join(PLUGIN, d), `${d}/`));
  assert.deepStrictEqual(Object.keys(INVENTORY).sort(), claude.sort());
});

test('@add-opencode-support every prompt has a description and its ID', () => {
  for (const [file, name] of Object.entries(INVENTORY)) {
    const head = frontmatter(read(file));
    assert.ok(field(head, 'description'), file);
    assert.strictEqual(field(head, 'name'), name, file);
  }
  assert.strictEqual(field(frontmatter(read('agents/bobbin-worker.md')), 'mode'), 'subagent');
});

test('@add-opencode-support no prompt keeps a Claude variable or tool name', () => {
  const claude = [/CLAUDE_[A-Z_]+/, /\$\{/, /AskUserQuestion/, /`(Agent|Skill|Bash|Edit|Write|Read)` tool/,
    /subagent_type|disallowedTools|run_in_background/, /\.claude\//];
  for (const file of Object.keys(INVENTORY)) {
    const text = read(file);
    for (const pattern of claude) assert.doesNotMatch(text, pattern, `${file}: ${pattern}`);
  }
});

test('@opencode-model-overrides the conductor names every MODEL_ROLE line', () => {
  const text = read('skills/conductor/SKILL.md');
  for (const role of ['worker', 'escalator', 'fixer']) {
    assert.ok(text.includes(`\`MODEL_ROLE: ${role}\``), role);
  }
});

test('@add-opencode-support scripts are called by absolute path in the generated copy', () => {
  let calls = 0;
  for (const file of Object.keys(INVENTORY)) {
    const text = read(file);
    for (const [, placeholder] of text.matchAll(/\{\{([^}]*)\}\}/g)) {
      assert.strictEqual(placeholder, 'BOBBIN_ROOT', file);
    }
    for (const [, script] of text.matchAll(/\bnode "([^"]+)"/g)) {
      const m = /^\{\{BOBBIN_ROOT\}\}\/generated\/(scripts\/[a-z-]+\.js)$/.exec(script);
      assert.ok(m, `${file}: ${script}`);
      assert.ok(fs.existsSync(path.join(PLUGIN, m[1])), `${file}: ${script}`);
      calls += 1;
    }
  }
  assert.ok(calls > 0);
});

test('@compact-between-steps the OpenCode command names pauseLine and savedReport', () => {
  const text = read('commands/go.md');
  for (const s of ['pauseLine', 'savedReport']) assert.ok(text.includes(s), s);
  const row = (step) => text.split('\n').find((l) => l.startsWith(`| \`${step}\` |`)) || '';
  for (const step of ['commit', 'review']) {
    assert.ok(row(step).includes('`pauseLine` as the last line'), step);
    assert.ok(!row(step).includes('`question` tool'), step);
  }
  const review = row('review');
  assert.ok(review.indexOf('bobbin_host_report') > -1 && review.indexOf('bobbin_host_report') < review.indexOf('pauseLine'));
  assert.ok(row('archive').includes('`savedReport` is false'));
  assert.doesNotMatch(text, /I committed, continue here|I merged it, archive now/);
});
