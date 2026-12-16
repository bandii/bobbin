'use strict';
// Path normalization for hook scripts. Hook input uses Windows paths on Windows, while a
// worker's Bash (Git Bash) shows POSIX forms such as /c/Users/... or /tmp/....
// Everything is returned with forward slashes in one form per platform.

const os = require('os');
const path = require('path');

function normalizePath(p, opts = {}) {
  if (typeof p !== 'string' || p === '') return p;
  const platform = opts.platform || process.platform;
  if (platform !== 'win32') {
    let out = path.posix.normalize(p);
    if (out.length > 1 && out.endsWith('/')) out = out.slice(0, -1);
    return out;
  }

  let s = p.replace(/\\/g, '/');
  const tmpdir = (opts.tmpdir || os.tmpdir()).replace(/\\/g, '/');

  let m;
  if ((m = /^\/([a-zA-Z])(\/.*)?$/.exec(s))) {
    // Git Bash drive form: /c/Users -> C:/Users
    s = `${m[1].toUpperCase()}:${m[2] || '/'}`;
  } else if ((m = /^\/tmp(\/.*)?$/.exec(s))) {
    // Git Bash maps /tmp to the user's temp folder.
    s = tmpdir + (m[1] || '');
  }
  s = s.replace(/^([a-zA-Z]):/, (_, d) => `${d.toUpperCase()}:`);

  // Normalize . and .. segments while keeping a drive root or UNC prefix.
  const unc = s.startsWith('//');
  let out = path.posix.normalize(s);
  if (unc && !out.startsWith('//')) out = '/' + out;
  if (out.length > 3 && out.endsWith('/')) out = out.slice(0, -1);
  if (/^[A-Z]:$/.test(out)) out += '/';
  return out;
}

function samePath(a, b, opts = {}) {
  const platform = opts.platform || process.platform;
  const na = normalizePath(a, opts);
  const nb = normalizePath(b, opts);
  if (typeof na !== 'string' || typeof nb !== 'string') return false;
  return platform === 'win32' ? na.toLowerCase() === nb.toLowerCase() : na === nb;
}

module.exports = { normalizePath, samePath };
