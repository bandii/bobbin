'use strict';
// verify-gate (SubagentStop). Placeholder in Bobbin 0.1.0: reads its input and lets every stop
// through. Behavior is defined by openspec/specs/verify-gate/spec.md.

const { readHookInput } = require('../lib/input.js');

readHookInput();
process.exit(0);
