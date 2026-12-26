'use strict';
// A fake machine for install.js tests: tools, plugins and files live in a state object,
// and install commands change that state like the real commands would.
const path = require('path');

function fakeEnv(overrides = {}) {
  const state = {
    platform: 'linux',
    homedir: '/home/dev',
    envVars: {},
    node: '24.1.0',
    tools: { git: 'git version 2.45.1', npm: '10.9.0', claude: '2.1.329 (Claude Code)', openspec: '2.4.1', opencode: '2.6.7' },
    skills: true,
    plugins: [{ id: 'bobbin@bandii', version: '0.1.0', enabled: true }],
    marketplaces: [{ name: 'bandii' }],
    // OpenCode: its OpenSpec skills, the lines of `opencode plugin list` (made up, not captured from a
    // real host) and the package versions that npm offers.
    opencodeSkills: true,
    opencodePlugins: ['@bandii/bobbin@0.1.2'],
    npmOffers: ['0.1.2'],
    answers: [],
    failCommands: [],
    ...overrides,
  };
  const calls = [];
  const lines = [];
  const prompts = [];
  const tempDirs = [];
  const claudeHome = state.envVars.CLAUDE_CONFIG_DIR || path.join(state.homedir, '.claude');
  // `skills` is true for both OpenSpec skills, or a list of the installed ones.
  const hasClaudeSkill = (p) => ['openspec-propose', 'openspec-archive-change']
    .some((skill) => p === path.join(claudeHome, 'skills', skill, 'SKILL.md')
      && (Array.isArray(state.skills) ? state.skills.includes(skill) : state.skills));
  const configHome = state.envVars.XDG_CONFIG_HOME || path.join(state.homedir, '.config');
  const opencodeSkillFiles = ['openspec-propose', 'openspec-archive-change']
    .map((skill) => path.join(configHome, 'opencode', 'skills', skill, 'SKILL.md'));

  function run(argv, opts = {}) {
    calls.push({ argv, cwd: opts.cwd });
    const line = argv.join(' ');
    const ok = (stdout = '') => ({ ok: true, status: 0, stdout, stderr: '' });
    if (state.failCommands.some((f) => line.startsWith(f))) {
      return { ok: false, status: 1, stdout: '', stderr: `simulated failure of ${line}` };
    }
    const [cmd, ...args] = argv;
    if (!(cmd in state.tools) || state.tools[cmd] == null) return { ok: false, status: null, stdout: '', stderr: '', notFound: true };
    if (args[0] === '--version') return ok(`${state.tools[cmd]}\n`);
    if (cmd === 'npm' && args[0] === 'install') {
      state.tools.openspec = args[2].split('@').pop();
      return ok('added 1 package\n');
    }
    if (cmd === 'openspec' && args[0] === 'init') {
      if (args.includes('opencode')) state.opencodeSkills = true;
      else state.skills = true;
      return ok('Initialized\n');
    }
    if (cmd === 'opencode' && args[0] === 'plugin') {
      if (args[1] === 'list') return ok(state.opencodePlugins.map((p) => `${p}\n`).join(''));
      if (args[1] === 'add') {
        const version = args[2].split('@').pop();
        if (!state.npmOffers.includes(version)) {
          return { ok: false, status: 1, stdout: '', stderr: `npm error 404 No match found for version ${version}` };
        }
        state.opencodePlugins.push(args[2]);
        return ok('Added plugin\n');
      }
    }
    if (cmd === 'claude' && args[0] === 'plugin') {
      const sub = args.slice(1).join(' ');
      if (sub === 'list --json') return ok(JSON.stringify(state.plugins));
      if (sub === 'marketplace list --json') return ok(JSON.stringify(state.marketplaces));
      if (sub === 'marketplace add https://github.com/bandii/claude-marketplace.git') {
        state.marketplaces.push({ name: 'bandii' });
        return ok('Added marketplace: bandii\n');
      }
      if (sub === 'install bobbin@bandii') {
        if (!state.marketplaces.some((m) => m.name === 'bandii')) return { ok: false, status: 1, stdout: '', stderr: 'marketplace not found' };
        state.plugins.push({ id: 'bobbin@bandii', version: '0.1.0', enabled: true });
        return ok('Installed plugin: bobbin@bandii\n');
      }
      if (args[1] === 'enable' && state.plugins.some((p) => p.id === args[2])) {
        state.plugins.find((p) => p.id === args[2]).enabled = true;
        return ok('Enabled\n');
      }
    }
    return { ok: false, status: 1, stdout: '', stderr: `unexpected command ${line}` };
  }

  const env = {
    platform: state.platform,
    get nodeVersion() {
      return state.node;
    },
    homedir: state.homedir,
    envVars: state.envVars,
    run,
    exists: (p) => hasClaudeSkill(p) || (opencodeSkillFiles.includes(p) && state.opencodeSkills),
    prompt: async (q) => {
      prompts.push(q);
      return state.answers.length ? state.answers.shift() : false;
    },
    out: (text) => lines.push(...String(text).split('\n')),
    makeTempDir: () => {
      const d = `/tmp/bobbin-install-${tempDirs.length}`;
      tempDirs.push(d);
      return d;
    },
    removeDir: () => {},
    readTestedVersions: () => ({ openspec: '2.4.1', node: '22.20.0' }),
    readOpencodeVersions: () => ({ opencode: '2.6.7', bobbin: '0.1.2' }),
  };
  const installCalls = () =>
    calls
      .filter((c) => !c.argv.includes('--version') && !c.argv.includes('--json') && c.argv.join(' ') !== 'opencode plugin list')
      .map((c) => c.argv.join(' '));
  return { env, state, calls, lines, prompts, tempDirs, installCalls, output: () => lines.join('\n') };
}

module.exports = { fakeEnv };
