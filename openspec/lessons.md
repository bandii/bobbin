# Lessons learned (written by Bobbin, edit freely)

## Planning

- A story that adds an OpenCode hook also needs `export/opencode/lib/host-check.js` and `test/export/host-check.test.js` in its Paths, because the host check must refuse a run without that hook. (add-opencode-support, 2026-12-25)
