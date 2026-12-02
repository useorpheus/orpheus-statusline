---
description: Add the Orpheus status line (5-hour and weekly usage, resets, model, folder) to Claude Code
argument-hint: "[--color] [--compact] [--replace]"
allowed-tools: Bash(node:*)
---
Run this one command with the Bash tool and show the user its output as it is:

`node "${CLAUDE_PLUGIN_ROOT}/bin/orpheus-statusline.js" install $ARGUMENTS`

Only these flags are allowed in the arguments: --color, --compact, --replace. Drop anything else before you run it.
If the output says the user already has a status line, tell them they can run `/orpheus-statusline:install --replace`, and that `/orpheus-statusline:uninstall` puts their old line back.
Do nothing else: do not edit any file yourself.
