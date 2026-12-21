'use strict';
// worker-guard end to end: the hook script with real hook input on stdin.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const {spawnSync} = require('child_process');

const SCRIPT = path.join(__dirname, '..', '..', 'plugin', 'hooks', 'worker-guard.js');

function run(command, extra = {}) {
    const input = {
        session_id: 's', hook_event_name: 'PreToolUse', cwd: 'C:\\repo', tool_name: 'Bash',
        tool_input: {command}, agent_id: 'w1', agent_type: 'bobbin:bobbin-worker', ...extra,
    };
    return spawnSync(process.execPath, [SCRIPT], {input: JSON.stringify(input), encoding: 'utf8'});
}

test('@hooks.worker-guard a worker commit is blocked with the reason on stderr', () => {
    const r = run('cd /repo/.bobbin/worktrees/a.b && git commit -m x');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Workers do not run `git commit`/);
    assert.match(r.stderr, /the conductor commits/);
});

test('@hooks.worker-guard a branch switch gets the git restore hint', () => {
    const r = run('git checkout main');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /git restore <file>/);
});

test('@hooks.worker-guard Conductor commits: the main session is never blocked', () => {
    const r = run('git commit -m x', {agent_type: undefined, agent_id: undefined});
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '');
});

test('@hooks.worker-guard read-only git from a worker and other tools pass', () => {
    assert.equal(run('git status').status, 0);
    assert.equal(run('git commit -m x', {tool_name: 'Edit'}).status, 0);
    const odd = spawnSync(process.execPath, [SCRIPT], {
        input: '{"agent_type":"bobbin:bobbin-worker","tool_name":"Bash","tool_input":{}}',
        encoding: 'utf8'
    });
    assert.equal(odd.status, 0);
});

test('@gate-and-tier-rules.guard a worker git fetch is blocked, git log passes', () => {
    const r = run('git fetch origin');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Workers do not run `git fetch`/);
    assert.match(r.stderr, /only run read-only git/);
    assert.match(r.stderr, /RESULT: blocked/);
    const log = run('git log --oneline -3');
    assert.equal(log.status, 0);
    assert.equal(log.stderr, '');
});

test('@gate-and-tier-rules.guard a blocked global option is named in the reason', () => {
    const r = run('git -c core.pager=less log');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /`git -c <\.\.\.>`/);
});

// --- worker-mcp: MCP calls are checked against the mcp list of the main checkout's bobbin.yaml ---

const fs = require('fs');
const os = require('os');

function mcpRepo(yaml) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-guard-'));
    spawnSync('git', ['init', '-q'], {cwd: dir});
    if (yaml !== null) fs.writeFileSync(path.join(dir, 'bobbin.yaml'), yaml);
    return dir;
}

const BASE = 'components:\n  app:\n    paths: ["**"]\n    tests: none\n';

function runMcp(yaml, tool, extra = {}) {
    const dir = mcpRepo(yaml);
    try {
        return run('', {cwd: dir, tool_name: tool, tool_input: {}, ...extra});
    } finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
}

const WITH_MCP = `${BASE}mcp: [context7, github/get_file_contents]\n`;

test('@worker-mcp.guard a worker may call a listed server', () => {
    const r = runMcp(WITH_MCP, 'mcp__context7__query-docs');
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '');
});

test('@worker-mcp.guard a worker call to an unlisted server is blocked and the reason lists the entries', () => {
    const r = runMcp(WITH_MCP, 'mcp__slack__send_message');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /mcp__slack__send_message/);
    assert.match(r.stderr, /context7/);
    assert.match(r.stderr, /github\/get_file_contents/);
    assert.match(r.stderr, /RESULT: blocked/);
});

test('@worker-mcp.guard a tool entry allows only that tool', () => {
    assert.equal(runMcp(WITH_MCP, 'mcp__github__get_file_contents').status, 0);
    assert.equal(runMcp(WITH_MCP, 'mcp__github__create_pull_request').status, 2);
});

test('@worker-mcp.guard the main session may call any MCP tool', () => {
    const r = runMcp(WITH_MCP, 'mcp__slack__send_message', {agent_type: undefined, agent_id: undefined});
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '');
    // no file is read: a repo without bobbin.yaml does not matter
    assert.equal(runMcp(null, 'mcp__slack__send_message', {agent_type: undefined, agent_id: undefined}).status, 0);
});

test('@worker-mcp.guard an invalid bobbin.yaml blocks the worker MCP call with the error', () => {
    const r = runMcp('components: [unclosed\n  x: : :\n', 'mcp__context7__query-docs');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /bobbin\.yaml/);
});

test('@worker-mcp.guard a missing bobbin.yaml blocks the worker MCP call', () => {
    const r = runMcp(null, 'mcp__context7__query-docs');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /bobbin\.yaml not found/);
});

test('@worker-mcp.guard without an mcp list every worker MCP call is blocked', () => {
    const r = runMcp(BASE, 'mcp__context7__query-docs');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /allows no MCP tools/);
});

test('@worker-mcp.guard a worker outside any git repo fails closed on an MCP call', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-nogit-'));
    try {
        const r = run('', {cwd: dir, tool_name: 'mcp__context7__query-docs', tool_input: {}});
        assert.equal(r.status, 2);
        assert.notEqual(r.stderr, '');
    } finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
});

test('@worker-mcp.guard the git check still fails open on a non-repo cwd', () => {
    assert.equal(run('git status').status, 0);
});

// --- worker-skills: Skill calls are checked against skills.worker ---

function runSkill(yaml, skill, extra = {}) {
    const dir = mcpRepo(yaml);
    try {
        const toolInput = skill === undefined ? {} : {skill};
        return run('', {cwd: dir, tool_name: 'Skill', tool_input: toolInput, ...extra});
    } finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
}

const WITH_SKILLS = `${BASE}skills:\n  worker: [db-migration, my-plugin:api-style]\n  planning: [planner-only]\n`;

test('@worker-skills.guard a worker may call a listed skill', () => {
    const r = runSkill(WITH_SKILLS, 'db-migration');
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '');
    assert.equal(runSkill(WITH_SKILLS, 'my-plugin:api-style').status, 0);
});

test('@worker-skills.guard an unlisted skill is blocked and the reason names it and the allowed ones', () => {
    const r = runSkill(WITH_SKILLS, 'frontend-design');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /frontend-design/);
    assert.match(r.stderr, /db-migration/);
    assert.match(r.stderr, /my-plugin:api-style/);
});

test('@worker-skills.guard a skill listed only in skills.planning is blocked', () => {
    assert.equal(runSkill(WITH_SKILLS, 'planner-only').status, 2);
});

test('@agent-notes.guard without a skills map any named skill is allowed', () => {
    const r = runSkill(BASE, 'db-migration');
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '');
});

test('@agent-notes.guard with only skills.planning an unlisted worker skill is allowed', () => {
    assert.equal(runSkill(`${BASE}skills:\n  planning: [planner-only]\n`, 'frontend-design').status, 0);
});

test('@agent-notes.guard with worker: [] a skill is blocked', () => {
    const r = runSkill(`${BASE}skills:\n  worker: []\n`, 'db-migration');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /allows no skills/);
});

test('@agent-notes.guard without a skills map a Bobbin skill, a missing name and an invalid bobbin.yaml are blocked', () => {
    const b = runSkill(BASE, 'bobbin:conductor');
    assert.equal(b.status, 2);
    assert.match(b.stderr, /never run Bobbin skills/);
    assert.equal(runSkill(BASE, undefined).status, 2);
    const bad = runSkill('components: [unclosed\n  x: : :\n', 'db-migration');
    assert.equal(bad.status, 2);
    assert.match(bad.stderr, /bobbin\.yaml/);
});

test('@worker-skills.guard a Bobbin skill is always blocked, even with an invalid bobbin.yaml', () => {
    const r = runSkill(WITH_SKILLS, 'bobbin:conductor');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /never run Bobbin skills/);
    const bad = runSkill('components: [unclosed\n  x: : :\n', 'bobbin:conductor');
    assert.equal(bad.status, 2);
    assert.match(bad.stderr, /never run Bobbin skills/);
});

test('@worker-skills.guard an invalid bobbin.yaml blocks a worker skill call with the error', () => {
    const r = runSkill('components: [unclosed\n  x: : :\n', 'db-migration');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /bobbin\.yaml/);
});

test('@worker-skills.guard a missing tool_input.skill is blocked', () => {
    assert.equal(runSkill(WITH_SKILLS, undefined).status, 2);
});

test('@worker-skills.guard the main session may call any skill', () => {
    const r = runSkill(WITH_SKILLS, 'bobbin:planning', {agent_type: undefined, agent_id: undefined});
    assert.equal(r.status, 0);
    assert.equal(r.stderr, '');
});
