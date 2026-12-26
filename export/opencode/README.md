# Bobbin for OpenCode

**Status: beta.** Commands and settings can still change.

Bobbin runs [OpenSpec](https://openspec.dev/) changes with stricter rules. It turns each task group into a story, gives each story to a worker in its own git worktree, tests the result, and merges only green work. When a story fails, Bobbin tries again, then uses a stronger model, then asks you.

This package is for [OpenCode](https://opencode.ai) V2. For Claude Code, use the [Bobbin plugin](https://github.com/bandii/bobbin#start) instead; it needs no npm package.

## Install

You need OpenCode 2.6.7, Git and Node.js 22.20 or newer. In a terminal:

```text
opencode plugin add @bandii/bobbin@latest
```

This adds Bobbin to your global OpenCode configuration.  Then start a new OpenCode session in the root of your repository and run `/bobbin:setup`.

| Type | To |
|---|---|
| `/bobbin:setup` | prepare the repository, once |
| `/bobbin:go "export orders as CSV"` | take a change from idea to archive |
| `/bobbin:run add-csv-export` | build, test and merge the stories of a planned change |
| `/bobbin:report add-csv-export` | see attempts, models, tokens and time |
| `/bobbin:report --all` | see [what fills the context](https://github.com/bandii/bobbin/blob/master/docs/quick-start.md#what-the-report-tells-you), over all runs |

Between the steps of `/bobbin:go`, Bobbin [compacts the session](https://github.com/bandii/bobbin/blob/master/docs/quick-start.md#compaction), so one session can carry a whole change; `compact: false` in `bobbin.yaml` switches this off.

Bobbin also adds three skills (`bobbin:conductor`, `bobbin:planning`, `bobbin:bobbin-scan`) and one subagent (`bobbin:bobbin-worker`). Your default agent and model stay as they are.

With `@latest`, OpenCode updates the package by itself. To check or update by hand, run `opencode plugin check` and `opencode plugin update`.

## Before you use it

- **Guards, not a security boundary.** Bobbin stops its workers from writing git and from reporting untested work as done. This catches honest mistakes. Know the [limits](https://github.com/bandii/bobbin/blob/master/docs/design.md#13-guards-and-their-limits).
- **No connection of its own.** The package's code sends no data. Your prompts and code go to the model provider you chose in OpenCode. See [Privacy and safety](https://github.com/bandii/bobbin/blob/master/docs/privacy-and-safety.md#the-opencode-package).

## More

- [OpenCode setup, permissions and models](https://github.com/bandii/bobbin/blob/master/docs/quick-start.md#opencode-setup)
- [How it works](https://github.com/bandii/bobbin/blob/master/docs/design.md#16-the-opencode-package)
- [Questions and bugs](https://github.com/bandii/bobbin/issues)
- [Security policy](https://github.com/bandii/bobbin/blob/master/SECURITY.md)

## License

[MIT](https://github.com/bandii/bobbin/blob/master/LICENSE). The bundled `js-yaml` is MIT too; its license is in `generated/lib/vendor/`.
