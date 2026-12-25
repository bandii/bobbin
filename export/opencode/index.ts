// The OpenCode entrypoint of Bobbin. It stays thin: the adapter logic is CommonJS in lib/.
// No command, skill, agent or hook is registered yet.
import { Plugin } from "@opencode/plugin";

export default Plugin.define({
  id: "bobbin",
  setup: () => {},
});
