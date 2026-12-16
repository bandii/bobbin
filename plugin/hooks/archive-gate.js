'use strict';
// archive-gate (UserPromptSubmit). Placeholder in Bobbin 0.1.0: reads its input and lets every
// prompt through. Behavior is defined by openspec/specs/archive-gate/spec.md.

const { readHookInput } = require('../lib/input.js');

readHookInput();
process.exit(0);
