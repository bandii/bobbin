# Privacy and safety

## In short

- Bobbin's own code opens no network connection. It collects no data and sends none.
- It works with git and files on your machine. It never pushes.
- It runs your test commands with your own user rights.
- `/bobbin:report` reads the saved Claude Code sessions of your project.
- Its guards catch honest mistakes. They are not a security boundary.

## What Bobbin reads

- **Your repository and git history**, to plan, build and check stories.
- **Three hooks** see some of what happens in Claude Code, in every repository while the plugin is enabled:

| Hook | What it sees |
|---|---|
| `archive-gate.js` | Each prompt you type. It only checks whether it is an OpenSpec archive command, and stores nothing |
| `worker-guard.js` | Each `Bash`, MCP and `Skill` call. It leaves at once when the caller is not a Bobbin worker, and stores nothing |
| `verify-gate.js` | The last message of each subagent that stops. It leaves at once when it is not a Bobbin worker. For a worker it keeps failed checks in `.bobbin/` |

- **Saved sessions.** `/bobbin:report` (also when `/bobbin:go` starts it) opens every session file of this project in `~/.claude/projects` (or `$CLAUDE_CONFIG_DIR/projects`) to find the runs of the change. It takes times, token counts, model names, story names, results, test run outcomes and the number of questions. It shows no text of your conversation. The script sends nothing. The report is printed in your Claude Code session, so the model sees it like any command output.
- **Claude Code settings.** `/bobbin:setup` reads your allow rules to show which are missing. It never writes settings. It also looks for installed OpenSpec skills, including those in your home folder.

## What Bobbin writes

- Branches, commits and worktrees in git, for the stories and for the branch `bobbin/<change>`. You merge that branch yourself.
- `.bobbin/`, scratch data that git ignores.
- Ticks in `tasks.md`. Planning and re-planning can also edit the files of a change.
- After a question to you: `bobbin.yaml`, `openspec/config.yaml` and `openspec/lessons.md`.
- `bobbin-report.md` in the change folder, with `--save`.

Workers edit files in their own worktree. OpenSpec, which Bobbin uses, writes its change folders and, at setup, its skills on your machine.

## What Bobbin runs

- `git` and `node`. Your git hooks run as usual.
- The commands in `bobbin.yaml`, with your own rights. The scan in setup also tries the proposed test commands, and names each one first.
- `openspec`, and after your yes in setup `npm install -g @fission-ai/openspec` and `openspec init`.

Workers are Claude Code agents. They can run other shell commands as far as your permission rules allow.

## What leaves your machine

Nothing goes out through Bobbin's own code. But:

- **Claude Code** sends prompts and code to the model, as in every session. Workers are such sessions.
- **`npm`** downloads OpenSpec.
- **OpenSpec** sends anonymous usage data unless you set `OPENSPEC_TELEMETRY=0`.
- **Your test commands** and git hooks can do anything, including network calls.

## What Bobbin blocks

For Bobbin workers only:

- git commands that write;
- MCP tools that `bobbin.yaml` does not list;
- `bobbin:` skills, and skills outside `skills.worker` when that list exists;
- finishing as "done" before the tests of the story pass.

In your own session, `archive-gate.js` stops an OpenSpec archive command that you type while the Bobbin run of the change is not finished.

These guards have gaps. Read [what they do not catch](design.md#13-guards-and-their-limits).

## Lessons

`openspec/lessons.md` changes how later plans are made. You approve each line before it goes in. Delete the file to end this.

## Remove Bobbin

Run `claude plugin uninstall bobbin@bobbin`, then delete the folder `.bobbin/` and run `git worktree prune`. Your branches, `bobbin.yaml`, `openspec/`, permission rules and OpenSpec stay until you remove them.

## Report a problem

- Bugs and questions: the [issue page](https://github.com/bandii/bobbin/issues).
- Security problems: use the "Report a vulnerability" button on the [Security tab](https://github.com/bandii/bobbin/security) of the repository, not a public issue.
