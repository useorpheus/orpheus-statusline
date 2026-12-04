---
description: Disconnect this computer from Orpheus. Stops and removes the connector service and deletes this computer's Orpheus key.
allowed-tools: Bash(node:*)
---
Run this one command with the Bash tool and show the user its output as it is:

`node "${CLAUDE_PLUGIN_ROOT}/scripts/connector.mjs" uninstall --forget`

Then tell the user: the computer stays in the Orpheus list as offline until they remove it in Orpheus, and `/orpheus:connect` connects it again.
Do nothing else: do not edit any file.
