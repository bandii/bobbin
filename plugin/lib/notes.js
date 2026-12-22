'use strict';
// Shared helper for notes from bobbin.yaml. A note is text or a pointer { file }.

const path = require('path');

// The text for a note, or null when there is none. A pointer becomes a read instruction
// with the path joined to `root` (the worker's worktree, or the main checkout).
function noteText(note, root) {
    if (typeof note === 'string') return note.trim() || null;
    if (note && typeof note === 'object' && typeof note.file === 'string' && note.file) {
        return `Read \`${path.join(root, note.file)}\` for these notes.`;
    }
    return null;
}

module.exports = {noteText};
