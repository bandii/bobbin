'use strict';
// A fake machine for install.js tests: tools, plugins and files live in a state object,
// and install commands change that state like the real commands would.
const path = require('path');

function fakeEnv(overrides = {}) {
  const state = {
    platform: 'linux',
    homedir: '/home/dev',
    node: '24.1.0',
    tools: { git: 'git version 2.45.1', npm: '10.9.0', claude: '2.1.329 (Claude Code)', openspec: '2.4.1' },
    skills: true,
    plugins: [{ id: 'bobbin@bobbin', version: '0.1.0', enabled: true }],
    marketplaces: [{ name: 'bobbin' }],
    answers: [],
    failCommands: [],
    ...overrides,
  };
  const calls = [];
  const lines = [];
  const prompts = [];
  const tempDirs = [];
  const skillFile = path.join(state.homedir, '.claude', 'skills', 'openspec-propose', 'SKILL.md');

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
      state.skills = true;
      return ok('Initialized\n');
    }
    if (cmd === 'claude' && args[0] === 'plugin') {
      const sub = args.slice(1).join(' ');
      if (sub === 'list --json') return ok(JSON.stringify(state.plugins));
      if (sub === 'marketplace list --json') return ok(JSON.stringify(state.marketplaces));
      if (sub.startsWith('marketplace add')) {
        state.marketplaces.push({ name: 'bobbin' });
        return ok('Added marketplace: bobbin\n');
      }
      if (sub === 'install bobbin@bobbin') {
        if (!state.marketplaces.some((m) => m.name === 'bobbin')) return { ok: false, status: 1, stdout: '', stderr: 'marketplace not found' };
        state.plugins.push({ id: 'bobbin@bobbin', version: '0.1.0', enabled: true });
        return ok('Installed plugin: bobbin@bobbin\n');
      }
      if (sub === 'enable bobbin@bobbin') {
        state.plugins.find((p) => p.id === 'bobbin@bobbin').enabled = true;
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
    run,
    exists: (p) => p === skillFile && state.skills,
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
  };
  const installCalls = () =>
    calls.filter((c) => !c.argv.includes('--version') && !c.argv.includes('--json')).map((c) => c.argv.join(' '));
  return { env, state, calls, lines, prompts, tempDirs, installCalls, output: () => lines.join('\n') };
}

module.exports = { fakeEnv };
