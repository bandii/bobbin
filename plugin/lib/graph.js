'use strict';
// Cycle search for dependency lists (bobbin.yaml `depends_on`, tasks.md `Depends`).

// Returns the first cycle found as names in order with the start repeated at the end
// (["a", "b", "a"]), or null. Nodes are visited in the given order, so the result is stable.
// Edges to names that are not in `nodes` are skipped; callers report those separately.
function findCycle(nodes, edgesOf) {
  const known = new Set(nodes);
  const state = new Map(); // undefined = new, 1 = on the current path, 2 = finished
  const stack = [];

  function visit(node) {
    state.set(node, 1);
    stack.push(node);
    for (const next of edgesOf(node) || []) {
      if (!known.has(next)) continue;
      if (state.get(next) === 1) return [...stack.slice(stack.indexOf(next)), next];
      if (!state.has(next)) {
        const found = visit(next);
        if (found) return found;
      }
    }
    stack.pop();
    state.set(node, 2);
    return null;
  }

  for (const node of nodes) {
    if (state.has(node)) continue;
    const found = visit(node);
    if (found) return found;
  }
  return null;
}

module.exports = { findCycle };
