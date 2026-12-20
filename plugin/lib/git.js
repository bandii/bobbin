'use strict';
// Small git helpers for hooks and the conductor. Every call is an argument array run without a
// shell; a failure throws an Error whose message carries git's stderr, then its stdout.

const path = require('path');
const { execFileSync } = require('child_process');
const { normalizePath } = require('./paths.js');

function git(args, cwd) {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
  } catch (err) {
    const parts = [err.stderr, err.stdout].map((x) => (x ? String(x).trim() : '')).filter(Boolean);
    const detail = parts.length ? parts.join('\n') : err.message;
    const e = new Error(`git ${args.join(' ')} failed: ${detail}`);
    e.status = err.status;
    throw e;
  }
}

// The repository's main checkout (not a linked worktree), from any directory inside it.
function mainCheckout(cwd) {
  const common = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], cwd).trim();
  return normalizePath(path.dirname(common));
}

// Top level of the checkout or worktree that contains cwd.
function topLevel(cwd) {
  return normalizePath(git(['rev-parse', '--show-toplevel'], cwd).trim());
}

// Uncommitted changes against HEAD plus untracked, non-ignored files, as `/` paths relative to
// the worktree. Renames and copies give the new path.
function changedFiles(worktree) {
  const out = git(['status', '--porcelain=v1', '-z', '--untracked-files=all'], worktree);
  const parts = out.split('\0');
  const files = [];
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i];
    if (!entry) continue;
    const status = entry.slice(0, 2);
    files.push(entry.slice(3));
    if (/[RC]/.test(status)) i++; // the next field is the old path
  }
  return [...new Set(files)];
}

// Files that differ between the trees of `base` and HEAD (committed changes only), as `/` paths
// without duplicates. --no-renames turns a move into a delete plus an add, so both paths show.
function diffFiles(worktree, base) {
  const out = git(['diff', '--name-only', '--no-renames', '-z', base, 'HEAD', '--'], worktree);
  return [...new Set(out.split('\0').filter(Boolean))];
}

function branchExists(name, cwd) {
  try {
    git(['rev-parse', '--verify', '--quiet', `refs/heads/${name}`], cwd);
    return true;
  } catch (err) {
    if (err.status === 1) return false;
    throw err;
  }
}

// Whether `branch` is an ancestor of `into` (default HEAD).
function isMerged(branch, cwd, into = 'HEAD') {
  try {
    git(['merge-base', '--is-ancestor', branch, into], cwd);
    return true;
  } catch (err) {
    if (err.status === 1) return false;
    throw err;
  }
}

module.exports = { git, mainCheckout, topLevel, changedFiles, diffFiles, branchExists, isMerged };
