'use strict';
// What fills the context of the workers and of the conductor. Pure: it reads no file. Both hosts
// pass the same neutral records: { contexts, resets, results, dir? }, where a result is
// { tool, path, chars, at, failed } and `tool` is the neutral name (`read`, `shell: npm`, ...).

const {normalizePath} = require('./paths.js');

const MIN_SHARE = 1; // percent of the role's context
const MIN_FAILED = 3;
const TOP = 5;
const CHARS_PER_TOKEN = 4; // a rough rule: the sizes of tools and files are estimates

const BOBBIN_SCRIPTS = 'Bobbin scripts';
const BOBBIN_SCRIPT = /bobbin.*[\\/]scripts[\\/](?:epic|go|report|scan|setup|stories|tier)\.js$/i;

// One word of a shell command: quoted parts and unquoted characters without a separator.
const WORD = /(?:"(?:\\.|[^"\\])*"|'[^']*'|\$\((?:[^()]|\([^()]*\))*\)|`[^`]*`|\\.|[^\s;&|<>()"'`\\])+/.source;
// What may stand before the program: comments, `cd <folder> &&`, variable assignments and the
// call operator of PowerShell.
const PREFIXES = [
  /^\s+/,
  /^#[^\n]*/,
  /^[(&]/,
  new RegExp(`^cd(?:[ \\t]+/[dD])?[ \\t]+${WORD}[ \\t]*(?:&&|;|\\n)`),
  new RegExp(`^(?:export[ \\t]+|\\$env:)?[A-Za-z_]\\w*(?:\\+?=|[ \\t]+=[ \\t]*)(?:${WORD})?(?=\\s|;|&|$)[ \\t]*(?:&&|;)?`),
];

// The row of a shell command: its program only. Arguments can hold secrets, so nothing else of the
// command is returned, and a first word that does not look like a program name is `shell: other`.
function shellItem(command) {
  let rest = String(command || '');
  const words = rest.match(/"[^"]*"|'[^']*'|[^\s"';&|<>()]+/g) || [];
  if (words.some((w) => BOBBIN_SCRIPT.test(w.replace(/^["']|["']$/g, '')))) return BOBBIN_SCRIPTS;
  for (let cut = true; cut;) {
    cut = false;
    for (const re of PREFIXES) {
      const m = re.exec(rest);
      if (!m) continue;
      rest = rest.slice(m[0].length);
      cut = true;
    }
  }
  const first = /^(?:"([^"]*)"|'([^']*)'|([^\s;&|<>()]+))/.exec(rest);
  const word = first ? first[1] || first[2] || first[3] || '' : '';
  const name = word.split(/[\\/]/).pop().replace(/\.(exe|cmd|ps1)$/i, '');
  return `shell: ${/^(?:\[\[?|[\w.+-]+)$/.test(name) ? name : 'other'}`;
}

const isAbsolute = (p) => p.startsWith('/') || /^[A-Za-z]:\//.test(p);

// The name of a file row: the path relative to the main checkout, with worktrees joined to it and
// the planning files of all changes joined. null when the file has no row. `dir` is the folder that
// a relative path starts from.
function fileItem(file, main, {dir, platform = process.platform} = {}) {
  if (typeof file !== 'string' || file === '' || !main) return null;
  const win = platform === 'win32';
  const fold = (s) => (win ? s.toLowerCase() : s);
  const root = normalizePath(main, {platform}).replace(/\/$/, '');
  let full = normalizePath(file, {platform});
  if (!isAbsolute(full)) full = normalizePath(`${dir || main}/${file}`, {platform});
  if (!fold(full).startsWith(`${fold(root)}/`)) return null;
  const flags = win ? 'i' : '';
  const rel = full.slice(root.length + 1)
    .replace(new RegExp('^\\.bobbin/(?:worktrees|epics)/[^/]+/', flags), '');
  if (new RegExp('^\\.bobbin(?:/|$)', flags).test(rel)) return null;
  const planning = new RegExp('^openspec/changes/(?:archive/)?[^/]+/(.+)$', flags).exec(rel);
  return planning ? `${planning[1]} of the change` : rel;
}

const isShell = (tool) => tool === BOBBIN_SCRIPTS || tool.startsWith('shell: ');
const FILE_TOOLS = new Set(['read', 'edit', 'write']);
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byShare = (a, b) => b.share - a.share || byName(a.item, b.item);

// The calls that carried a result: from `at` to the next compaction or the end.
function carried({at}, calls, resets) {
  const end = resets.reduce((min, r) => (r >= at && r < min ? r : min), calls);
  return Math.max(0, end - at);
}

// The rows of one role: the starting context, then the tools and files that matter.
function roleRows(role, records, main, platform) {
  let total = 0; // the context of all model calls
  const start = {used: 0, chars: 0, carried: 0};
  const tools = new Map();
  const files = new Map();
  const entry = (map, key, item) => {
    if (!map.has(key)) map.set(key, {item, used: 0, failed: 0, chars: 0, carried: 0});
    return map.get(key);
  };
  const add = (row, result, calls) => {
    row.used++;
    row.chars += result.chars || 0;
    row.carried += (result.chars || 0) / CHARS_PER_TOKEN * calls;
  };

  for (const record of records) {
    const contexts = record.contexts || [];
    if (contexts.length) {
      start.used++;
      start.chars += contexts[0];
      for (const n of contexts) {
        total += n;
        start.carried += Math.min(contexts[0], n);
      }
    }
    for (const result of record.results || []) {
      const calls = carried(result, contexts.length, record.resets || []);
      const tool = entry(tools, result.tool, result.tool);
      add(tool, result, calls);
      if (result.failed) tool.failed++;
      if (!FILE_TOOLS.has(result.tool)) continue;
      const name = fileItem(result.path, main, {dir: record.dir, platform});
      if (name === null) continue;
      const file = entry(files, platform === 'win32' ? name.toLowerCase() : name, name);
      if (result.tool === 'read') add(file, result, calls);
      if (result.failed) file.failed++;
    }
  }
  if (!total) return [];

  const row = (kind, item, used, failed, tokens, sum) =>
    ({role, kind, item, used, failed, tokens, share: sum / total});
  const pick = (map, kind) => [...map.values()]
    .map((e) => row(kind, e.item, e.used, kind === 'tool' && isShell(e.item) ? null : e.failed,
      e.used ? Math.round(e.chars / CHARS_PER_TOKEN / e.used) : null, e.carried))
    .filter((r) => r.share * 100 >= MIN_SHARE || r.failed >= MIN_FAILED)
    .sort(byShare)
    .slice(0, TOP);

  return [
    row('start', 'starting context', start.used, null, Math.round(start.chars / start.used), start.carried),
    ...[...pick(tools, 'tool'), ...pick(files, 'file')].sort(byShare),
  ];
}

// The rows of the context table: the workers first, then the conductor. A row is
// { role, kind: 'start'|'tool'|'file', item, used, failed, tokens, share }. `share` is a fraction of
// the role's context, `failed` is null where failures are not counted, `tokens` is the average of one
// use and null without a use. A role without a model call has no row.
function contextUse({main, conductors = [], workers = [], platform = process.platform}) {
  return [
    ...roleRows('worker', workers, main, platform),
    ...roleRows('conductor', conductors, main, platform),
  ];
}

module.exports = {MIN_SHARE, MIN_FAILED, TOP, shellItem, fileItem, contextUse};
