# orpheus-statusline

A free status line for Claude Code. It shows how much of your 5-hour and weekly Claude limit you have used, when each limit resets, the model and the folder.

```
5h 42% resets 4:10pm | week 61% resets Mon 9:00am | Opus 5.5 | api-server
```

- Free. No account and no sign-in.
- Runs on your computer. It has no network code, so it sends nothing.
- One command adds it, one command puts your old line back.

## Install

Needs Node.js 18 or newer.

```
npx -y https://useorpheus.com/dl/statusline/orpheus-statusline.tgz install
```

It adds one `statusLine` entry to `~/.claude/settings.json` and saves a backup of that file first. If you already have a status line, the install does not replace it: run the command again with `--replace`. For color, add `--color` (a percent turns yellow from 80% and red from 95%).

## Install as a Claude Code plugin

Inside Claude Code:

```
/plugin install orpheus-statusline --marketplace useorpheus/orpheus-statusline
```

On an older Claude Code, use two steps:

```
/plugin marketplace add useorpheus/orpheus-statusline
/plugin install orpheus-statusline@useorpheus
```

Then run `/orpheus-statusline:install` (add `--color` for color). `/orpheus-statusline:uninstall` puts your old line back.

## The mod (Claude Code 2.1.287 and newer)

The plugin also holds a Claude Code mod, `hooks/register.tsx`. It loads with the plugin, with no install step and no settings change, and keeps your usage in the status-line row under the prompt:

```
week ━━━━━━── 75% resets Sat 2:00am
```

- A small meter and the percent for each window: `5h` and `week`. The percent turns yellow from 80% and red from 95%.
- In a narrow pane it drops the word "resets", then the meters, then the times.
- If you have a status-line command, the mod adds its row under that line. If your line already shows usage (for example the `orpheus-statusline` command above), the mod adds nothing.
- `/orpheus-usage` prints both windows with the day and time each one resets.

It reads the same figures Claude Code gives a status line, through the mod API (`$.session.usage()` and the `session.measure` event). It makes no network request, writes no file and runs no process. On an older Claude Code the mod does not load, and the status-line command above works as before.

Run many Claude accounts and agents from one board: [useorpheus.com](https://useorpheus.com/?utm_source=github&utm_medium=readme&utm_campaign=orph_devdist_v1&utm_content=mod)

## Remove

```
npx -y https://useorpheus.com/dl/statusline/orpheus-statusline.tgz uninstall
```

It removes the entry. If you had a status line before, it puts that one back.

## What the line shows

| Part | Meaning |
|---|---|
| `5h 42%` | You have used 42% of your 5-hour limit. |
| `resets 4:10pm` | The 5-hour limit resets at this time, in your local time. |
| `week 61%` | You have used 61% of your weekly limit. |
| `resets Mon 9:00am` | The weekly limit resets on this day, at this time. |
| `Opus 5.5` | The model of this session. |
| `api-server` | The folder you are in. |

The line fits 80 columns. In a narrower pane it gets shorter: it drops the folder first, then the model.

## What it reads, what it sends

- **Reads:** the data that Claude Code gives a status line each time the line updates: the usage percents, the reset times, the model and the folder.
- **Sends:** nothing. The script has no network code. It needs no account and no sign-in.
- **Never opens:** your prompts, code, transcripts or tokens.
- **Writes:** only at install and remove: one `statusLine` entry in `~/.claude/settings.json`, with a backup of that file first.

The whole script is one file: [bin/orpheus-statusline.js](bin/orpheus-statusline.js). The install command downloads it from useorpheus.com one time.

Claude Code sends usage numbers for a Claude Pro or Max login, after the first reply in a session. With an API key there is no 5-hour or weekly limit to show.

## More than one Claude account?

This line shows the account that the current Claude Code session uses. [Orpheus](https://useorpheus.com/?utm_source=github&utm_medium=readme&utm_campaign=orph_devdist_v1) shows every account on one board, with the agents on each, and moves an idle agent to the account with the most room.

![The Orpheus board with sample data: three Claude accounts, each with its weekly and 5-hour use and its agents](docs/orpheus-board.png)

*Sample data. Nothing here is a real account.*

### Connect a computer from Claude Code: the `orpheus` plugin

This marketplace also holds the `orpheus` plugin. It connects this computer to Orpheus with one command, with no token to paste:

```
/plugin install orpheus --marketplace useorpheus/orpheus-statusline
/orpheus:connect
```

`/orpheus:connect` runs the Orpheus connector. It prints a link and a code; you open the link, sign in or make an account, and click Connect computer. `/orpheus:status` shows the state and `/orpheus:disconnect` stops the connector and deletes this computer's key. Unlike the status line, the plugin needs an Orpheus account, and the connector sends the names, state and output of your Claude Code sessions in tmux to Orpheus: [what it sends and never sends](https://useorpheus.com/claude-code-plugin?utm_source=github&utm_medium=readme&utm_campaign=orph_devdist_v1&utm_content=plugin#privacy). Source: [plugins/orpheus](plugins/orpheus).

More: [useorpheus.com/statusline](https://useorpheus.com/statusline?utm_source=github&utm_medium=readme&utm_campaign=orph_devdist_v1) and [useorpheus.com/claude-code-plugin](https://useorpheus.com/claude-code-plugin?utm_source=github&utm_medium=readme&utm_campaign=orph_devdist_v1)

## Tests

```
npm test                    # node tests of the line logic
claude plugin test .        # the mod's render tests
claude plugin validate .
```

## License

MIT
