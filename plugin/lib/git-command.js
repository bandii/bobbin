'use strict';
// Finds git commands a worker must not run in a Bash command line. This is a best-effort reader
// of shell text, not a shell: it splits compound commands, follows $(...), backticks and
// `bash -c` strings, skips heredoc bodies and common wrappers, and then looks at the git
// subcommand against an allow-list. Behavior: openspec/specs/worker-guard/spec.md.

// The only git subcommands a worker may run. Everything else is blocked (worker-guard spec,
// "Allowed git commands"); `checkout` and `branch` have extra rules in checkGit.
const ALLOWED = new Set([
  'status', 'diff', 'log', 'show', 'blame', 'grep', 'ls-files', 'ls-tree', 'cat-file', 'rev-parse',
  'rev-list', 'describe', 'shortlog', 'merge-base', 'name-rev', 'for-each-ref', 'show-ref',
  'check-ignore', 'check-attr', 'version', 'help', 'restore', 'checkout', 'branch',
]);
// Global options that can make git start other programs (pager, aliases, external diff).
const RUNS_PROGRAMS = new Set(['-c', '--config-env', '--exec-path']);
const GIT_OPTS_WITH_VALUE = new Set(['-C', '--git-dir', '--work-tree', '--namespace']);
// `git branch` may only list or show branches: these flags, and values for the ones that take one.
const BRANCH_LIST_FLAGS = new Set([
  '--show-current', '--list', '-l', '-a', '--all', '-r', '--remotes', '-v', '-vv', '--verbose',
  '--color', '--no-color', '--column', '--no-column', '--ignore-case', '-i', '--omit-empty',
]);
const BRANCH_LIST_WITH_VALUE = new Set(['--contains', '--no-contains', '--merged', '--no-merged', '--points-at', '--sort', '--format']);
const SUBST = '\u0000subst\u0000';
const SHELLS = /^(bash|sh|zsh|dash|ksh)(\.exe)?$/i;
const MAX_DEPTH = 8;

const basename = (w) => w.replace(/\\/g, '/').split('/').pop();

// Splits shell text into simple commands (arrays of words). Substitutions are parsed into
// commands of their own; their place in the word is kept as an opaque marker.
function parseCommands(text, depth = 0) {
  const commands = [];
  if (depth > MAX_DEPTH || typeof text !== 'string') return commands;
  let words = [];
  let word = null;
  let skipNextWord = false; // redirect target
  const heredocs = [];

  const endWord = () => {
    if (word !== null) {
      if (skipNextWord) skipNextWord = false;
      else words.push(word);
    }
    word = null;
  };
  const endCommand = () => {
    endWord();
    if (words.length) commands.push(words);
    words = [];
  };
  const add = (s) => {
    word = (word || '') + s;
  };

  // Returns the index just after the `)` that closes a `$(` starting at body index i.
  const closeParen = (i) => {
    let d = 1;
    let q = null;
    for (; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '\\' && q === '"') i++;
        else if (c === q) q = null;
      } else if (c === '\\') i++;
      else if (c === "'" || c === '"') q = c;
      else if (c === '(') d++;
      else if (c === ')' && --d === 0) return i;
    }
    return text.length;
  };

  const substitution = (i) => {
    // text[i] is '$' and text[i+1] is '('
    const end = closeParen(i + 2);
    commands.push(...parseCommands(text.slice(i + 2, end), depth + 1));
    add('\u0000subst\u0000');
    return end; // index of ')'
  };
  const backtick = (i) => {
    let end = i + 1;
    while (end < text.length && text[end] !== '`') end += text[end] === '\\' ? 2 : 1;
    commands.push(...parseCommands(text.slice(i + 1, end), depth + 1));
    add('\u0000subst\u0000');
    return end;
  };

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];

    if (c === '\n') {
      endCommand();
      // skip pending heredoc bodies
      while (heredocs.length) {
        const { delim, strip } = heredocs.shift();
        let j = i + 1;
        for (;;) {
          if (j >= text.length) { i = text.length; break; }
          const nl = text.indexOf('\n', j);
          const line = text.slice(j, nl < 0 ? text.length : nl).replace(/\r$/, '');
          j = nl < 0 ? text.length : nl + 1;
          if ((strip ? line.replace(/^\t+/, '') : line) === delim) { i = j - 1; break; }
          if (nl < 0) { i = text.length; break; }
        }
      }
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') { endWord(); continue; }
    if (c === '#' && word === null) {
      while (i + 1 < text.length && text[i + 1] !== '\n') i++;
      continue;
    }
    if (c === '\\') {
      if (next === '\n') { i++; continue; }
      if (next !== undefined) add(next);
      i++;
      continue;
    }
    if (c === "'") {
      const end = text.indexOf("'", i + 1);
      add(text.slice(i + 1, end < 0 ? text.length : end));
      if (word === null) word = '';
      i = end < 0 ? text.length : end;
      continue;
    }
    if (c === '"') {
      if (word === null) word = '';
      let j = i + 1;
      for (; j < text.length && text[j] !== '"'; j++) {
        if (text[j] === '\\' && j + 1 < text.length) { add(text[j + 1]); j++; }
        else if (text[j] === '$' && text[j + 1] === '(') j = substitution(j);
        else if (text[j] === '`') j = backtick(j);
        else add(text[j]);
      }
      i = j;
      continue;
    }
    if (c === '$' && next === '(') { i = substitution(i); continue; }
    if (c === '`') { i = backtick(i); continue; }
    if (c === ';' || c === '|' || c === '&' || c === '(' || c === ')') {
      endCommand();
      if ((c === '&' || c === '|') && next === c) i++;
      continue;
    }
    if (c === '<' || c === '>') {
      endWord();
      if (c === '<' && next === '<' && text[i + 2] !== '<') {
        // heredoc: <<WORD, <<-WORD, <<'WORD', <<"WORD"
        let j = i + 2;
        const strip = text[j] === '-';
        if (strip) j++;
        while (text[j] === ' ' || text[j] === '\t') j++;
        const m = /^(['"]?)([^\s'";&|<>()]+)\1/.exec(text.slice(j));
        if (m) {
          heredocs.push({ delim: m[2], strip });
          i = j + m[0].length - 1;
        } else i = j - 1;
        continue;
      }
      // other redirections: consume the operator, drop the target word
      let j = i;
      while (text[j + 1] === '>' || text[j + 1] === '<' || text[j + 1] === '&' || text[j + 1] === '|') j++;
      i = j;
      if (/[0-9-]/.test(text[i + 1] || '') && text[i] === '&') {
        while (/[0-9-]/.test(text[i + 1] || '')) i++; // 2>&1
      } else {
        skipNextWord = true;
      }
      continue;
    }
    // a fd number right before a redirect (2>file) belongs to the operator
    if (/[0-9]/.test(c) && word === null && (next === '>' || next === '<')) continue;
    add(c);
  }
  endCommand();
  return commands;
}

// Removes leading assignments and wrappers; returns the words of the real command.
function unwrap(words) {
  let w = words.slice();
  for (let guard = 0; guard < 10 && w.length; guard++) {
    while (w.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0])) w.shift();
    if (!w.length) return w;
    const cmd = basename(w[0]).toLowerCase();
    if (cmd === 'env') {
      w.shift();
      while (w.length && (w[0].startsWith('-') || /^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0]))) {
        const opt = w.shift();
        if (opt === '-u' || opt === '--unset' || opt === '-C' || opt === '--chdir' || opt === '-S') w.shift();
      }
    } else if (cmd === 'command') {
      w.shift();
      if (w[0] === '-v' || w[0] === '-V') return []; // a lookup, not a run
      while (w.length && w[0].startsWith('-')) w.shift();
    } else if (cmd === 'exec' || cmd === 'nohup' || cmd === 'time' || cmd === 'builtin') {
      w.shift();
      while (w.length && w[0].startsWith('-')) w.shift();
    } else if (cmd === 'sudo') {
      w.shift();
      while (w.length && w[0].startsWith('-')) {
        const opt = w.shift();
        if (['-u', '-g', '-C', '-D', '-h', '-p', '-U', '-r', '-t'].includes(opt)) w.shift();
      }
    } else if (cmd === 'xargs') {
      w.shift();
      while (w.length && w[0].startsWith('-')) {
        const opt = w.shift();
        if (/^-[ILPdEsan]$/.test(opt)) w.shift(); // options whose value is the next word
      }
    } else {
      return w;
    }
  }
  return w;
}

// Returns what blocks a git call (the subcommand or option), or null when it is allowed.
function checkGit(args) {
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) {
    const opt = args[i];
    const name = opt.split('=')[0];
    if (RUNS_PROGRAMS.has(name) && (name !== '--exec-path' || opt.includes('='))) return name;
    i += GIT_OPTS_WITH_VALUE.has(opt) ? 2 : 1;
  }
  const sub = args[i];
  if (sub === undefined) return null; // `git`, `git --version`, `git -C x`
  // A subcommand from a variable or a substitution cannot be read, so it is not allowed.
  if (sub.includes(SUBST) || sub.includes('$') || !ALLOWED.has(sub)) return sub.replace(new RegExp(SUBST, 'g'), '$(...)');
  const rest = args.slice(i + 1);
  if (sub === 'checkout') {
    if (rest.some((a) => ['-b', '-B', '--orphan', '--detach'].includes(a))) return sub;
    return rest.includes('--') ? null : sub;
  }
  if (sub === 'branch') {
    for (let k = 0; k < rest.length; k++) {
      const a = rest[k];
      const name = a.split('=')[0];
      if (BRANCH_LIST_WITH_VALUE.has(name)) {
        if (!a.includes('=')) k++;
        continue;
      }
      if (BRANCH_LIST_FLAGS.has(name)) continue;
      // with --list, the remaining words are name patterns
      if (!a.startsWith('-') && rest.some((x) => x === '--list' || x === '-l')) continue;
      return sub;
    }
    return null;
  }
  return null;
}

// Returns { subcommand, segment } for the first blocked git command, or null.
function findBlockedGit(command, depth = 0) {
  for (const words of parseCommands(command, depth)) {
    const w = unwrap(words);
    if (!w.length) continue;
    const name = basename(w[0]).toLowerCase();
    if (SHELLS.test(name)) {
      const ci = w.findIndex((a, k) => k > 0 && /^-[A-Za-z]*c[A-Za-z]*$/.test(a));
      if (ci > 0 && w[ci + 1] !== undefined) {
        const found = findBlockedGit(w[ci + 1], depth + 1);
        if (found) return found;
      }
      continue;
    }
    if (name === 'cmd' || name === 'cmd.exe') {
      const ci = w.findIndex((a, k) => k > 0 && /^\/[ck]$/i.test(a));
      if (ci > 0) {
        const found = findBlockedGit(w.slice(ci + 1).join(' '), depth + 1);
        if (found) return found;
      }
      continue;
    }
    if (/^git(\.exe)?$/.test(name)) {
      const sub = checkGit(w.slice(1));
      if (sub) return { subcommand: sub, segment: w.join(' ').replace(/\u0000subst\u0000/g, '$(...)') };
    }
  }
  return null;
}

module.exports = { parseCommands, unwrap, findBlockedGit, ALLOWED };
