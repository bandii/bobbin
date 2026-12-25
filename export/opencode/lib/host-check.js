'use strict';
// The preflight of /bobbin:setup, /bobbin:run and the run step of /bobbin:go: the tool
// bobbin.host.check. It only reads: the host version, the required hook, skills, MCP servers, models
// and the bobbin.yaml of the main checkout. It never selects a model for the calling session.
const fs = require('fs');
const path = require('path');
const {checkConfig} = require('../generated/lib/validate-config.js');
const {mainCheckout} = require('../generated/lib/git.js');
const {ALIASES} = require('../generated/lib/models.js');

const ROOT = path.join(__dirname, '..');
// The verify gate runs in this hook, so no run starts without it.
const REQUIRED_HOOK = 'experimental.idle';

// A copy of `ctx` that records which session hooks were registered through it. A failure of the
// required hook is recorded instead of thrown, so the check can still report it.
function watchHooks(ctx) {
  const hooks = {registered: new Set(), failure: null};
  const hook = async (name, ...rest) => {
    let registration;
    try {
      registration = await ctx.session.hook(name, ...rest);
    } catch (err) {
      if (name !== REQUIRED_HOOK) throw err;
      hooks.failure = err.message;
      return {
        dispose: async () => {
        }
      };
    }
    hooks.registered.add(name);
    return registration;
  };
  return {ctx: {...ctx, session: {...ctx.session, hook}}, hooks};
}

// [major, minor, patch, release], where a pre-release sorts before its release. Null when unreadable.
function parseVersion(text) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(-[^+]+)?(\+.*)?$/.exec(String(text ?? ''));
  return match ? [Number(match[1]), Number(match[2]), Number(match[3]), match[4] ? 0 : 1] : null;
}

function compareVersions(a, b) {
  const at = a.findIndex((part, i) => part !== b[i]);
  return at < 0 ? 0 : Math.sign(a[at] - b[at]);
}

function checkHost(ctx, hooks, root) {
  const tested = JSON.parse(fs.readFileSync(path.join(root, 'tested-versions.json'), 'utf8')).opencode;
  const version = ctx.app?.version ?? null;
  const errors = [];
  const warnings = [];
  const found = parseVersion(version);
  const order = found && compareVersions(found, parseVersion(tested));
  if (!found || order < 0) {
    errors.push(`unsupported host: OpenCode ${version ?? '(unknown version)'}; Bobbin needs ${tested} or newer`);
  } else if (order > 0) {
    warnings.push(`OpenCode ${version} is newer than the tested ${tested}`);
  }
  const hook = hooks.registered.has(REQUIRED_HOOK);
  if (!hook) {
    const why = hooks.failure ? `: ${hooks.failure}` : '';
    errors.push(`unsupported host: the hook ${REQUIRED_HOOK} of the verify gate is not registered${why}`);
  }
  return {ok: errors.length === 0, version, tested, hooks: {[REQUIRED_HOOK]: hook}, errors, warnings};
}

// The bobbin.yaml of the main checkout, also when the session works in a subfolder or a worktree.
function readConfig(directory) {
  let repo = directory;
  try {
    repo = mainCheckout(directory);
  } catch {
    // Not a git repository: look in the folder itself.
  }
  const result = checkConfig(repo);
  if (result.ok) return {status: 'ok', errors: [], config: result.config};
  const status = result.errors.some((e) => e.code === 'config-missing') ? 'missing' : 'invalid';
  return {status, errors: result.errors.map((e) => e.message), config: null};
}

// The aliases a run can dispatch with: every role at the top level and in each component.
function effectiveAliases(config) {
  const used = new Set([config, ...Object.values(config.components)].flatMap((c) => Object.values(c.models)));
  return ALIASES.filter((alias) => used.has(alias));
}

function resolveAlias(alias, entry, available) {
  if (!entry) {
    return {
      alias, ref: null, ok: false, problem: 'unmapped',
      message: `model alias "${alias}" has no mapping; add it under opencode.models in bobbin.yaml as provider/model`
    };
  }
  const {ref, provider, model, variant} = entry;
  const result = {alias, ref, provider, model, variant, ok: true};
  const fail = (problem, message) => ({
    ...result,
    ok: false,
    problem,
    message: `model alias "${alias}" (${ref}): ${message}`
  });
  const info = available.find((m) => m.providerID === provider && m.id === model && m.enabled !== false);
  if (!info) return fail('model-unavailable', `OpenCode does not offer the model ${provider}/${model}`);
  // "default" is the model without a variant.
  const variants = (info.variants ?? []).map((v) => v.id);
  if (variant && variant !== 'default' && !variants.includes(variant)) {
    const offered = variants.length ? `it offers ${variants.join(', ')}` : 'it has no variants';
    return fail('variant-unavailable', `the model ${provider}/${model} has no variant "${variant}"; ${offered}`);
  }
  return result;
}

// The list APIs answer {location, data}.
const list = async (api) => (await api.list()).data;

// `ok` says whether a run may start.
async function hostCheck(ctx, hooks, {root = ROOT} = {}) {
  const host = checkHost(ctx, hooks, root);
  const {config, ...state} = readConfig(ctx.location.directory);
  const errors = [...host.errors, ...state.errors];
  const warnings = [...host.warnings];

  let models = [];
  if (config) {
    try {
      const available = await list(ctx.model);
      models = effectiveAliases(config).map((alias) => resolveAlias(alias, config.opencode.models[alias], available));
      errors.push(...models.filter((m) => !m.ok).map((m) => m.message));
    } catch (err) {
      errors.push(`cannot list the models of OpenCode: ${err.message}`);
    }
  }

  // Skills and MCP servers are information: they never stop a run.
  const optional = async (what, api, map) => {
    try {
      return (await list(api)).map(map);
    } catch (err) {
      warnings.push(`cannot list the ${what} of OpenCode: ${err.message}`);
      return null;
    }
  };
  const skills = await optional('skills', ctx.skill, (s) => s.id);
  const servers = await optional('MCP servers', ctx.mcp, (s) => ({name: s.name, status: s.status?.status ?? null}));
  if (config && servers) {
    const connected = new Set(servers.filter((s) => s.status === 'connected').map((s) => s.name));
    for (const name of new Set(config.mcp.map((entry) => entry.server))) {
      if (!connected.has(name)) warnings.push(`the MCP server "${name}" of bobbin.yaml is not connected in OpenCode`);
    }
  }

  return {ok: errors.length === 0, host, config: state, models, skills, mcp: servers, errors, warnings};
}

// Registers bobbin.host.check; the model sees it as bobbin_host_check.
async function registerHostCheck(ctx, hooks, options) {
  if (!ctx.tool?.transform) return;
  await ctx.tool.transform((draft) => {
    draft.add({
      name: 'check',
      options: {namespace: 'bobbin.host', codemode: false},
      description: 'Bobbin preflight. Checks the OpenCode host and resolves the model aliases of bobbin.yaml. '
        + 'Call it when a Bobbin command says so. It changes nothing.',
      input: {type: 'object', properties: {}, additionalProperties: false},
      execute: async () => ({content: JSON.stringify(await hostCheck(ctx, hooks, options))}),
    });
  });
}

module.exports = {watchHooks, hostCheck, registerHostCheck};
