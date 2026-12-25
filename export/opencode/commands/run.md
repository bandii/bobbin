---
description: Build, verify and merge the stories of an OpenSpec change
argument-hint: <change> [sequential | <max workers>]
---

First call the tool `bobbin_host_check`. It changes nothing. When its `ok` is false, show its `errors` and stop: load no skill and run no script. Otherwise show its `warnings`, if any.

Then load the skill `bobbin:conductor` with the `skill` tool and follow it for this request: `$ARGUMENTS`

Start each worker with a `ref` that the check returned in `models`: the entry of the attempt's role (`worker`, `escalator` or `fixer`) first, and only when there is none, the entry of the attempt's effective alias. Do not change the model of your own session.
