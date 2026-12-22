'use strict';
// worker-guard (PreToolUse on Bash, MCP tools and Skill). Allows a Bobbin worker only read-only git
// commands and `git restore`; the conductor commits, merges and switches branches. A worker may
// call only the MCP entries listed in bobbin.yaml. Without skills.worker a worker may call any named
// skill; with skills.worker (even an empty list) only the listed ones. `bobbin:` skills are always
// blocked. Main-session calls are never touched.
// The git check fails open on any error (a guard, not a security boundary); the MCP and Skill checks fail closed.
// Behavior: openspec/specs/worker-guard/spec.md.

const {readHookInput, isWorker} = require('../lib/input.js');

function checkMcp(input) {
    try {
        const gitLib = require('../lib/git.js');
        const {loadGateConfig} = require('../lib/gate.js');
        const {isAllowed, formatEntries} = require('../lib/mcp.js');
        const main = gitLib.mainCheckout(input.cwd || process.cwd());
        const loaded = loadGateConfig(main);
        if (!loaded.ok) {
            process.stderr.write(`${loaded.message}\n`);
            return 2;
        }
        const entries = loaded.config.mcp || [];
        if (isAllowed(entries, input.tool_name)) return 0;
        const allowed = entries.length
            ? `The MCP entries allowed in bobbin.yaml are: ${formatEntries(entries).join(', ')}.`
            : 'bobbin.yaml allows no MCP tools for workers.';
        process.stderr.write(`Workers may not call \`${input.tool_name}\`. ${allowed} If you need this tool, finish with RESULT: blocked and name \`${input.tool_name}\`.\n`);
        return 2;
    } catch (err) {
        process.stderr.write(`worker-guard could not check the MCP call: ${err && err.message ? err.message : err}\n`);
        return 2;
    }
}

function checkSkill(input) {
    try {
        const {isAllowed, isBobbinSkill} = require('../lib/skills.js');
        const name = input.tool_input && input.tool_input.skill;
        if (isBobbinSkill(name)) {
            process.stderr.write(`Workers never run Bobbin skills (\`${name}\`); the conductor runs them. If you need this skill, finish with RESULT: blocked and name \`${name}\`.\n`);
            return 2;
        }
        const gitLib = require('../lib/git.js');
        const {loadGateConfig} = require('../lib/gate.js');
        const main = gitLib.mainCheckout(input.cwd || process.cwd());
        const loaded = loadGateConfig(main);
        if (!loaded.ok) {
            process.stderr.write(`${loaded.message}\n`);
            return 2;
        }
        const configured = loaded.config.skills ? loaded.config.skills.worker : null;
        // No skills.worker: any named skill is allowed (the bobbin: check above already ran).
        if ((configured === null || configured === undefined) && typeof name === 'string' && name !== '') return 0;
        const list = configured || [];
        if (isAllowed(list, name)) return 0;
        const shown = typeof name === 'string' && name !== '' ? `\`${name}\`` : 'a skill without a name';
        const allowed = list.length
            ? `The skills allowed in bobbin.yaml (skills.worker) are: ${list.join(', ')}.`
            : 'bobbin.yaml allows no skills for workers.';
        const again = typeof name === 'string' && name !== '' ? ` and name \`${name}\`` : '';
        process.stderr.write(`Workers may not call ${shown}. ${allowed} If you need this skill, finish with RESULT: blocked${again}.\n`);
        return 2;
    } catch (err) {
        process.stderr.write(`worker-guard could not check the Skill call: ${err && err.message ? err.message : err}\n`);
        return 2;
    }
}

function main() {
    let input;
    try {
        input = readHookInput();
    } catch {
        return 0;
    }
    if (!isWorker(input)) return 0;
    if (typeof input.tool_name === 'string' && input.tool_name.startsWith('mcp__')) return checkMcp(input);
    if (input.tool_name === 'Skill') return checkSkill(input);
    if (input.tool_name !== 'Bash') return 0;
    try {
        const {findBlockedGit} = require('../lib/git-command.js');
        const command = input.tool_input && input.tool_input.command;
        const found = findBlockedGit(typeof command === 'string' ? command : '');
        if (!found) return 0;
        const what = found.subcommand.startsWith('-') ? `git ${found.subcommand} <...>` : `git ${found.subcommand}`;
        let reason = `Workers do not run \`${what}\` (in: ${found.segment}); the conductor commits, merges and switches branches. Workers may only run read-only git (status, diff, log, show, blame, grep, ls-files, rev-parse, ...) and \`git restore\`. Edit files only, and leave your changes uncommitted in the worktree. If you need another git command, finish with RESULT: blocked and say why.`;
        if (found.subcommand === 'checkout' || found.subcommand === 'switch') {
            reason += ' To restore a file, use `git restore <file>` or `git checkout -- <file>`.';
        }
        process.stderr.write(`${reason}\n`);
        return 2;
    } catch {
        return 0;
    }
}

process.exit(main());
