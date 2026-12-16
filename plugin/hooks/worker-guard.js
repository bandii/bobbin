'use strict';
// worker-guard (PreToolUse on Bash). Placeholder in Bobbin 0.1.0: reads its input and allows
// every call. Behavior is defined by openspec/specs/worker-guard/spec.md.

const { readHookInput } = require('../lib/input.js');

readHookInput();
process.exit(0);
