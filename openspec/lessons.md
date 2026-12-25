# Lessons learned (written by Bobbin, edit freely)

## Planning

- A story that adds an OpenCode hook also needs `export/opencode/lib/host-check.js` and `test/export/host-check.test.js` in its Paths, because the host check must refuse a run without that hook. (add-opencode-support, 2026-12-25)
- The OpenCode package ships a copy of `plugin/lib`. Before a story removes or changes shared code there, plan an earlier story that adds the OpenCode replacement, or the export tests fail. (opencode-model-overrides, 2026-12-25)
