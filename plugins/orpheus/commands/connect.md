---
description: Connect this computer to Orpheus. You approve one link in the browser; no token to paste.
argument-hint: "[--new]"
allowed-tools: Bash(node:*)
---
Run this one command with the Bash tool:

`node "${CLAUDE_PLUGIN_ROOT}/scripts/connector.mjs" start $ARGUMENTS`

Only the flag `--new` is allowed in the arguments. Drop anything else before you run it.

Read the output:

- If it prints a link and an 8-character code and ends with the word `waiting`: show the user the link and the code together. Tell them to open the link, sign in or create an Orpheus account, check that the code matches, and click Connect computer. When they say they did, run the same command again with no arguments. It waits for the approval and finishes the setup.
- If it ends with `waiting` again, ask the user if they clicked Connect computer, then run the same command again.
- If it says the computer is connected, tell the user that this computer and its Claude Code sessions in tmux are now on their Orpheus board.
- If it prints an error, show it to the user as it is.

Do nothing else: do not edit any file, and do not run the connector in any other way.
