import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const NOW = Date.parse('2026-12-03T15:00:00Z')
const LIMITS = [
  { kind: 'five_hour', percentUsed: 42, resetsAt: new Date(NOW + 3 * 3600e3).toISOString() },
  { kind: 'seven_day', percentUsed: 61, resetsAt: new Date(NOW + 4 * 86400e3).toISOString() },
]
const LINE = (text: string | null, maxRows = 3) =>
  ({
    plugin: 'orpheus-statusline',
    surface: 'terminal',
    component: 'StatusLine',
    props: { text, isManaged: false, isWorking: false, maxRows, columns: 120 },
  }) as const

const engine = (on: Parameters<TestBody>[1], rateLimits: typeof LIMITS, percent?: number) => {
  on('command.register', () => ({ value: { command: 'orpheus-usage' } }))
  on('session.usage', () => ({ value: { startedAt: NOW, context: { window: 200000, percent }, rateLimits } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
}

test('with no status-line command, the row is the usage', async ($, on) => {
  engine(on, LIMITS, 10)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(LINE(null))
  expect((await ui.find({ type: 'Text', text: /42%/ }))?.text).toBe('42%')
  expect((await ui.find({ type: 'Text', text: /resets Mon/ }))?.text).toMatch(/resets Mon/)
  await ui.unmount()
})

test('a line that already shows usage is left alone', async ($, on) => {
  engine(on, LIMITS, 10)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(LINE('5h 42% resets 4:10pm | week 61% resets Mon 9:00am'))
  expect(await ui.find({ type: 'Text', text: /━/ })).toBeUndefined()
  await ui.unmount()
})

test('before the first reply it says so', async ($, on) => {
  engine(on, [])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(LINE(null))
  expect((await ui.find({ type: 'Text', text: /first reply/ }))?.text).toBe('Usage shows after the first reply')
  await ui.unmount()
})
