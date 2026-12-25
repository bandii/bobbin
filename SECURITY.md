# Security policy

## Supported versions

Only the latest release gets fixes. Update before you report.

## Report a vulnerability

Use the **Report a vulnerability** button on the [Security tab](https://github.com/bandii/bobbin/security) of this repository. Please do not open a public issue for a security problem.

Tell us what you did, what happened, and the version of Bobbin, OpenSpec and your host (Claude Code or OpenCode). You get a first answer within a week. This is a hobby project, so there is no paid bounty.

For a normal bug, use the [issue page](https://github.com/bandii/bobbin/issues) instead.

## Scope

In scope is the code of this repository: the plugin's scripts and hooks, the OpenCode package, and the installer. Out of scope are Claude Code, OpenCode, OpenSpec, npm and the test commands of your own project.

## What Bobbin's guards are, and are not

Bobbin stops its workers from writing git, from calling MCP tools that `bobbin.yaml` does not list, and from reporting a story as done before its tests pass.

**These guards catch honest mistakes. They are not a security boundary.** They do not contain a worker that tries to get around them, and they do not replace your own Claude Code permission rules. Their known gaps are written down in [the design notes](docs/design.md#13-guards-and-their-limits).

## What Bobbin reads, writes and runs

See [Privacy and safety](docs/privacy-and-safety.md). Bobbin's own code opens no network connection and sends no data: no telemetry, no analytics, no update check, and nothing to the author or to any third party. Tests in `test/packaging/publishing-info.test.js` fail the build if any shipped file gains a way to reach the network. The only third party that collects usage data is OpenSpec, which Bobbin drives, and setup offers to switch that off with `OPENSPEC_TELEMETRY=0` and `DO_NOT_TRACK=1`, writing nothing without your yes; npm and GitHub see only download requests, and an MCP server sees what a worker passes it when you list that server in `bobbin.yaml`. The privacy page lists all of them.
