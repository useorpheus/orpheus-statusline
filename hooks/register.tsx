// The Orpheus usage mod: keeps the 5-hour and weekly Claude usage and their reset times in the status-line row.
// Its data is the engine's own rate-limit figures, the same ones Claude Code hands a status-line command.
// It makes no network request and writes no file.
import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Limit } from '../types'
import { showsUsage, usageDetail, usageRow } from './usage-line.mjs'

const limits = atom({ plugin: 'orpheus-statusline', key: 'limits' } as const, [] as Limit[], { shape: 'limits-1' })
const hasReply = atom({ plugin: 'orpheus-statusline', key: 'hasReply' } as const, false)

const COMMAND = 'orpheus-usage'

const toLimits = (list: readonly { kind: string; percentUsed: number; resetsAt?: string }[]): Limit[] =>
  list.map(r => (r.resetsAt ? { kind: r.kind, percentUsed: r.percentUsed, resetsAt: r.resetsAt } : { kind: r.kind, percentUsed: r.percentUsed }))

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const usage = await $.session.usage()
    await update($, limits, () => toLimits(usage.rateLimits))
    await update($, hasReply, was => was || usage.context.percent != null || usage.rateLimits.length > 0)
    await $.command.register({ name: COMMAND, description: 'Show your 5-hour and weekly Claude usage and reset times' })
    // Reset times pass while nobody types: draw the row again each minute.
    $.clock.every(60_000, () => $.ui.invalidate('ui.render'))

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await update($, limits, () => toLimits(e.rateLimits))
    await update($, hasReply, was => was || e.context.percent != null || e.rateLimits.length > 0)

    return next(e)
  })

  on('command.run', { command: COMMAND }, async $ => {
    const text = usageDetail({ rateLimits: await read($, limits), hasReply: await read($, hasReply), nowMs: await $.clock.now() })

    return { text, isTextDisplayOnly: true }
  }).catch(() => ({ text: 'Usage is not available right now.', isTextDisplayOnly: true as const }))

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const text = e.props.text
    const list = await read($, limits)
    const replied = await read($, hasReply)
    // Leave the row alone where the line already shows usage (the orpheus-statusline command, or another one),
    // where there is no row to spare, and under someone else's line while there are no numbers yet.
    const isQuiet = showsUsage(text) || e.props.maxRows < 1 || (text != null && (e.props.maxRows < 2 || list.length === 0))

    if (isQuiet) {
      return next(e)
    }

    const { Box, Text } = $.ui.resolve(e)
    const pieces = usageRow({ rateLimits: list, hasReply: replied, nowMs: await $.clock.now(), columns: e.props.columns })
    const row = (
      <Box flexDirection="row">
        {pieces.map(p =>
          p.tone === 'dim' ? (
            <Text dimColor>{p.text}</Text>
          ) : p.tone === 'warn' ? (
            <Text color="warning">{p.text}</Text>
          ) : p.tone === 'error' ? (
            <Text color="error">{p.text}</Text>
          ) : (
            <Text>{p.text}</Text>
          ),
        )}
      </Box>
    )

    // What the engine and the mods beneath draw here (the person's status-line command, if any) stays on top.
    const theirs = await next(e)

    return (
      <Box flexDirection="column">
        {theirs}
        {row}
      </Box>
    )
  })
}
