# orpheus: connect this computer to Orpheus from Claude Code

A free Claude Code plugin. Run `/orpheus:connect`, approve one link in your browser, and the Claude Code sessions on this computer show on your [Orpheus](https://useorpheus.com/claude-code-plugin?utm_source=github&utm_medium=readme&utm_campaign=orph_devdist_v1&utm_content=plugin) board, with each Claude account's 5-hour and weekly use. One install also adds the Orpheus hooks and MCP tools. No token to paste and no settings to edit.

## Install

One line, inside Claude Code:

```
/plugin install orpheus --marketplace useorpheus/orpheus-statusline
```

On an older Claude Code: `/plugin marketplace add useorpheus/orpheus-statusline`, then `/plugin install orpheus@useorpheus`.

## Commands

| Command | What it does |
|---|---|
| `/orpheus:connect` | Runs the Orpheus connector. It prints a link and an 8-character code. Open the link, sign in or make an account, check the code and click Connect computer. Then Claude runs the same command again to finish. Add `--new` to connect this computer again as a new one. |
| `/orpheus:status` | Shows whether this computer is connected. |
| `/orpheus:disconnect` | Stops the connector, removes its background service and deletes this computer's key. |

Needs Node.js 18 or newer and tmux, on macOS or Linux. Your agents must run inside tmux to show on the board.

## Hooks and MCP tools (same install)

| Part | What it does |
|---|---|
| Hook on `AskUserQuestion` | A question Claude asks you also shows on your Orpheus board and phone. Answer it there. |
| Hook on `SessionStart` | Each new session (and each one after `/clear` or compaction) gets your workspace's long-term memory, when it is on. |
| MCP server `orpheus` | Tools `memory_search`, `memory_get`, `memory_add`, `ask_member` (a question with 2 to 5 answers) and `get_ask`. They go through the connector on this computer, so there is no token. |

Before you run `/orpheus:connect` they do nothing: the hooks exit at once and each tool says the computer is not connected. If you already ran `orpheus-connector hooks install`, the plugin's hooks step aside, so a question is never sent twice. No tool types into a terminal, runs a program or reads a file.

## What it sends, and what it never sends

- **The plugin** sends nothing itself. Each command runs one connector command through `npx` from the connector package bundled in this plugin (`vendor/`, MIT), after a SHA-256 check of that file ([scripts/connector.mjs](scripts/connector.mjs)). It downloads no code and edits no file. A pinned plugin commit pins the connector code too.
- **The connector sends** to Orpheus: the names and state of your Claude Code, Codex and OpenCode sessions in tmux, the output of a session you open on the board, and usage readings if your policy file allows them. It opens one outbound connection and listens on no port.
- **Never:** your SSH keys, your passwords, plain shell sessions or any session your policy file hides. The protocol has no command that runs a program or reads a file on your computer.

Full list: [useorpheus.com/security](https://useorpheus.com/security.html?utm_source=github&utm_medium=readme&utm_campaign=orph_devdist_v1&utm_content=plugin). Support: support@useorpheus.com.

## License

MIT
