'use strict';
// Claude Code model aliases, ordered from weakest to strongest.

const ALIASES = ['haiku', 'sonnet', 'opus', 'fable'];

function isKnown(alias) {
    return ALIASES.includes(alias);
}

// Position in the list, 0 = weakest. -1 for an unknown alias.
function rank(alias) {
    return ALIASES.indexOf(alias);
}

// The stronger of two known aliases (the one listed later). Throws on an unknown alias.
function stronger(a, b) {
    const ra = rank(a);
    const rb = rank(b);
    if (ra < 0) throw new Error(`Unknown model alias: ${a}`);
    if (rb < 0) throw new Error(`Unknown model alias: ${b}`);
    return rb > ra ? b : a;
}

module.exports = {ALIASES, isKnown, rank, stronger};
