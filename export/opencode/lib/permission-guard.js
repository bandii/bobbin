'use strict';
// The worker guard of OpenCode, in the permission hook "evaluate": the git, MCP and skill rules of
// plugin/hooks/worker-guard.js, for the agent bobbin:bobbin-worker only. It can only deny. The git
// check fails open on any error (a guard, not a security boundary); the MCP and skill checks fail
// closed. Behavior: the requirement "Worker permissions use the shared allow-lists".
const {findBlockedGit} = require('../generated/lib/git-command.js');
const {mainCheckout} = require('../generated/lib/git.js');
const {loadGateConfig} = require('../generated/lib/gate.js');
const {formatEntries} = require('../generated/lib/mcp.js');
const {isAllowed, isBobbinSkill} = require('../generated/lib/skills.js');

const WORKER = 'bobbin:bobbin-worker';

// How OpenCode builds the action name of an MCP tool: <server>_<tool>, with both parts normalized.
const normalize = (name) => String(name).replace(/[^a-zA-Z0-9_-]/g, '_');

function deny(event, message) {
  event.effect = 'deny';
  event.message = message;
}

// The bobbin.yaml of the main checkout, so a worker cannot loosen its own limits.
const loadConfig = (ctx) => loadGateConfig(mainCheckout(ctx.location.directory));

// `resources` are the commands OpenCode reads out of the shell line.
function checkShell(event) {
  try {
    for (const command of event.resources) {
      const found = findBlockedGit(command);
      if (!found) continue;
      const what = found.subcommand.startsWith('-') ? `git ${found.subcommand} <...>` : `git ${found.subcommand}`;
      let reason = `Workers do not run \`${what}\` (in: ${found.segment}); the conductor commits, merges and switches branches. Workers may only run read-only git (status, diff, log, show, blame, grep, ls-files, rev-parse, ...) and \`git restore\`. Edit files only, and leave your changes uncommitted in the worktree. If you need another git command, finish with RESULT: blocked and say why.`;
      if (found.subcommand === 'checkout' || found.subcommand === 'switch') {
        reason += ' To restore a file, use `git restore <file>` or `git checkout -- <file>`.';
      }
      deny(event, reason);
      return;
    }
  } catch {
    // Fail open.
  }
}

function checkSkill(ctx, event) {
  try {
    // A skill from a source has a second resource, <id>@<version>.
    const [id, ...rest] = event.resources;
    const names = [id, ...rest.filter((r) => !String(r).startsWith(`${id}@`))];
    for (const name of names) {
      if (isBobbinSkill(name)) {
        deny(event, `Workers never run Bobbin skills (\`${name}\`); the conductor runs them. If you need this skill, finish with RESULT: blocked and name \`${name}\`.`);
        return;
      }
    }
    const loaded = loadConfig(ctx);
    if (!loaded.ok) {
      deny(event, loaded.message);
      return;
    }
    const configured = loaded.config.skills ? loaded.config.skills.worker : null;
    const limited = configured !== null && configured !== undefined;
    for (const name of names) {
      const named = typeof name === 'string' && name !== '';
      // No skills.worker: any named skill is allowed (the bobbin: check above already ran).
      if (named && (!limited || isAllowed(configured, name))) continue;
      const shown = named ? `\`${name}\`` : 'a skill without a name';
      const allowed = limited && configured.length
        ? `The skills allowed in bobbin.yaml (skills.worker) are: ${configured.join(', ')}.`
        : 'bobbin.yaml allows no skills for workers.';
      const again = named ? ` and name \`${name}\`` : '';
      deny(event, `Workers may not call ${shown}. ${allowed} If you need this skill, finish with RESULT: blocked${again}.`);
      return;
    }
  } catch (err) {
    deny(event, `worker-guard could not check the skill call: ${err && err.message ? err.message : err}`);
  }
}

// An action is an MCP tool when it starts with the name of an MCP server of the host.
async function checkMcp(ctx, event) {
  const {action} = event;
  try {
    let servers;
    try {
      servers = (await ctx.mcp.list()).data.map((s) => normalize(s.name));
    } catch (err) {
      // Every MCP action has a "_"; of OpenCode's own actions, a worker needs only this one with it.
      if (action.includes('_') && action !== 'external_directory') {
        deny(event, `worker-guard could not check the MCP call \`${action}\`: ${err.message}`);
      }
      return;
    }
    // "_" also separates server and tool, so the longest server name that fits is taken.
    const server = servers.filter((s) => action.startsWith(`${s}_`)).sort((a, b) => b.length - a.length)[0];
    if (server === undefined) return;
    const loaded = loadConfig(ctx);
    if (!loaded.ok) {
      deny(event, loaded.message);
      return;
    }
    const entries = loaded.config.mcp || [];
    const listed = entries.some((e) => (e.tool === null
      ? normalize(e.server) === server
      : `${normalize(e.server)}_${normalize(e.tool)}` === action));
    if (listed) return;
    const allowed = entries.length
      ? `The MCP entries allowed in bobbin.yaml are: ${formatEntries(entries).join(', ')}.`
      : 'bobbin.yaml allows no MCP tools for workers.';
    deny(event, `Workers may not call \`${action}\`. ${allowed} If you need this tool, finish with RESULT: blocked and name \`${action}\`.`);
  } catch (err) {
    deny(event, `worker-guard could not check the MCP call: ${err && err.message ? err.message : err}`);
  }
}

// Changes `event` only to deny it.
async function evaluate(ctx, event) {
  if (event.agent !== WORKER || event.effect === 'deny') return;
  if (event.action === 'shell') checkShell(event);
  else if (event.action === 'skill') checkSkill(ctx, event);
  else await checkMcp(ctx, event);
}

async function registerPermissionGuard(ctx) {
  if (!ctx.permission?.hook) return;
  await ctx.permission.hook('evaluate', (event) => evaluate(ctx, event));
}

module.exports = {registerPermissionGuard};
