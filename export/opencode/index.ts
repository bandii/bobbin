// The OpenCode entrypoint of Bobbin. It stays thin: the adapter logic is CommonJS in lib/.
// No hook is registered yet.
import {createRequire} from "node:module";
import {Plugin} from "@opencode/plugin";

const require = createRequire(import.meta.url);
const {register} = require("./lib/registry.js");

export default Plugin.define({
  id: "bobbin",
  setup: (ctx) => register(ctx),
});
