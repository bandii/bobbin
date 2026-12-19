'use strict';
// Minimal glob matching for the `/` paths in bobbin.yaml and tasks.md.
// `**` spans any number of path segments (including none), `*` and `?` stay inside one
// segment, everything else is literal. Braces and character classes are not supported and
// are reported, so a pattern is never silently matched the wrong way.

const cache = new Map();

function isGlob(pattern) {
  return /[*?]/.test(pattern);
}

function compile(pattern) {
  if (cache.has(pattern)) return cache.get(pattern);
  if (/[{}[\]]/.test(pattern)) {
    throw new Error(`Unsupported pattern "${pattern}": braces and [ ] are not supported; list the paths separately`);
  }
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*' && pattern[i + 1] === '*') {
      i++;
      if (pattern[i + 1] === '/') {
        i++;
        re += '(?:[^/]*/)*'; // `**/` : zero or more whole segments
      } else {
        re += '.*'; // trailing `**` : anything below
      }
    } else if (c === '*') {
      re += '[^/]*';
    } else if (c === '?') {
      re += '[^/]';
    } else {
      re += c.replace(/[.+^$()|\\]/g, '\\$&');
    }
  }
  const compiled = new RegExp(`^${re}$`);
  cache.set(pattern, compiled);
  return compiled;
}

function matchGlob(pattern, filePath) {
  return compile(pattern).test(filePath);
}

// A concrete path the pattern matches, used to ask "does this glob lie inside that one?".
function samplePath(pattern) {
  return pattern.replace(/\*\*/g, 'x').replace(/[*?]+/g, 'x');
}

// True when two path patterns can name the same file: one, with wildcards replaced by a sample
// name, matches the other. Cheap and approximate; a miss only costs a rebase conflict.
function overlaps(a, b) {
  return matchGlob(a, samplePath(b)) || matchGlob(b, samplePath(a));
}

module.exports = { isGlob, matchGlob, samplePath, overlaps };
