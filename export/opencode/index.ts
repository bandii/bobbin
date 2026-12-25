// The OpenCode entrypoint of Bobbin. It stays thin: the adapter logic is CommonJS in lib/.
import {createRequire} from "node:module";
import {Plugin} from "@opencode/plugin";

const require = createRequire(import.meta.url);
const {register} = require("./lib/registry.js");
const {watchHooks, registerHostCheck} = require("./lib/host-check.js");
const {registerPermissionGuard} = require("./lib/permission-guard.js");
const {registerIdleGate} = require("./lib/idle-gate.js");
const {registerPromptGate} = require("./lib/prompt-gate.js");
const {registerSetup} = require("./lib/setup.js");
const {withReport} = require("./lib/session-report.js");

export default Plugin.define({
  id: "bobbin",
  setup: async (ctx) => {
    // Register every hook through host.ctx: the host check sees only those. Without the worker guard in
    // the permission hook and the verify gate in "experimental.idle", the check refuses every run.
    const host = watchHooks(ctx);
    // The guard comes first, so no worker agent exists before it.
    await registerPermissionGuard(host.ctx);
    // /bobbin:report computes its answer itself instead of prompting the model.
    await register(withReport(host.ctx));
    await registerIdleGate(host.ctx);
    await registerPromptGate(host.ctx);
    await registerSetup(host.ctx, host.hooks);
    await registerHostCheck(host.ctx, host.hooks);
  },
});
