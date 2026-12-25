'use strict';
// Checks a packed OpenCode package the way a user gets it: installs the file in an empty folder outside
// the repository, loads it in a real OpenCode server, and compares what OpenCode lists with what is packed.
// It calls no model and needs no account. OpenCode gets its own home folder, so your settings stay untouched.
//
//   node .github/scripts/check-opencode-package.js <file.tgz>
//
// Needs the `opencode` command in the version of export/opencode/tested-versions.json.

const {spawn, spawnSync} = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const NAME = '@bandii/bobbin';
const WAIT_MS = 45000;
const windows = process.platform === 'win32';
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// npm and opencode are .cmd files on Windows, which only start through a shell.
function run(command, args, options) {
  const quoted = windows ? args.map((a) => `"${a}"`) : args;
  const result = spawnSync(command, quoted, {encoding: 'utf8', shell: windows, ...options});
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed:\n${result.error || ''}${result.stdout}${result.stderr}`);
  }
  return result.stdout.trim();
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const {port} = server.address();
      server.close(() => resolve(port));
    });
  });
}

function stop(child) {
  if (child.exitCode !== null) return;
  if (windows) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
  else process.kill(-child.pid, 'SIGTERM');
}

// The names OpenCode must list, read from the installed package.
function expectedNames(pkg) {
  const files = (dir) => fs.readdirSync(path.join(pkg, dir)).map((f) => `bobbin:${path.basename(f, '.md')}`).sort();
  return {command: files('commands'), skill: files('skills'), agent: files('agents')};
}

async function main() {
  const archive = process.argv[2];
  if (!archive || !fs.existsSync(archive)) throw new Error('usage: check-opencode-package.js <file.tgz>');
  const source = json(path.join(ROOT, 'export', 'opencode', 'package.json'));
  const tested = json(path.join(ROOT, 'export', 'opencode', 'tested-versions.json')).opencode;

  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bobbin-package-')));
  let server;
  let log = '';
  try {
    const app = path.join(tmp, 'app');
    const repo = path.join(tmp, 'repo');
    const home = path.join(tmp, 'home');
    for (const dir of [app, path.join(repo, '.opencode'), home]) fs.mkdirSync(dir, {recursive: true});

    fs.writeFileSync(path.join(app, 'package.json'), '{"private": true}\n');
    run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', path.resolve(archive)], {cwd: app});
    const pkg = path.join(app, 'node_modules', ...NAME.split('/'));
    const {name, version} = json(path.join(pkg, 'package.json'));
    if (name !== NAME || version !== source.version) {
      throw new Error(`the file holds ${name}@${version}, expected ${NAME}@${source.version}`);
    }
    for (const file of ['README.md', 'LICENSE', 'generated/lib/vendor/js-yaml.LICENSE']) {
      if (!fs.existsSync(path.join(pkg, file))) throw new Error(`${file} is not packed`);
    }

    const env = {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      XDG_CONFIG_HOME: path.join(home, 'config'),
      XDG_DATA_HOME: path.join(home, 'data'),
      XDG_STATE_HOME: path.join(home, 'state'),
      XDG_CACHE_HOME: path.join(home, 'cache'),
      OPENCODE_SERVER_PASSWORD: crypto.randomUUID(),
    };
    const found = run('opencode', ['--version'], {env}).match(/\d+\.\d+\.\d+/)?.[0];
    if (found !== tested) throw new Error(`OpenCode is ${found}, tested is ${tested}`);

    run('git', ['init', '--quiet'], {cwd: repo});
    fs.writeFileSync(path.join(repo, '.opencode', 'opencode.jsonc'), JSON.stringify({plugins: [pkg]}));

    const port = await freePort();
    server = spawn('opencode', ['serve', '--hostname', '127.0.0.1', '--port', String(port)],
      {cwd: repo, env, shell: windows, detached: !windows});
    for (const stream of [server.stdout, server.stderr]) stream.on('data', (data) => { log += data; });
    server.on('error', (err) => { log += err.message; });

    const authorization = `Basic ${Buffer.from(`opencode:${env.OPENCODE_SERVER_PASSWORD}`).toString('base64')}`;
    const list = async (kind) => {
      const url = `http://127.0.0.1:${port}/api/${kind}?${new URLSearchParams({'location[directory]': repo})}`;
      const response = await fetch(url, {headers: {authorization}, signal: AbortSignal.timeout(10000)});
      if (!response.ok) throw new Error(`${kind}: HTTP ${response.status} ${await response.text()}`);
      const {data} = await response.json();
      return data.map((item) => [item.name, item.id].find((n) => /^bobbin:/.test(n))).filter(Boolean).sort();
    };

    // OpenCode loads plugins in the background, so the first answers can be empty.
    const expected = expectedNames(pkg);
    const end = Date.now() + WAIT_MS;
    for (;;) {
      let problem;
      try {
        const actual = {};
        for (const kind of Object.keys(expected)) actual[kind] = await list(kind);
        if (JSON.stringify(actual) === JSON.stringify(expected)) break;
        problem = `OpenCode lists ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`;
      } catch (err) {
        problem = err.message;
      }
      if (server.exitCode !== null) throw new Error(`OpenCode stopped: ${problem}`);
      if (Date.now() > end) throw new Error(problem);
      await sleep(500);
    }
    console.log(`${name}@${version} loads in OpenCode ${found}: ${Object.values(expected).flat().join(', ')}`);
  } catch (err) {
    if (log) err.message += `\n--- OpenCode log ---\n${log.replace(/server password .*/g, 'server password (hidden)').slice(-4000)}`;
    throw err;
  } finally {
    if (server) stop(server);
    await sleep(500);
    try {
      fs.rmSync(tmp, {recursive: true, force: true, maxRetries: 10, retryDelay: 200});
    } catch (err) {
      console.error(`could not remove ${tmp}: ${err.message}`);
    }
  }
}

main().catch((err) => {
  console.error(`check-opencode-package: ${err.message}`);
  process.exitCode = 1;
});
