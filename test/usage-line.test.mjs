import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { usageRow, plain, windowsOf, showsUsage, usageDetail, meter, levelOf, ABOUT_URL } from '../hooks/usage-line.mjs';

const require = createRequire(import.meta.url);
const TZ = 'America/New_York';
const NOW = Date.parse('2026-12-03T15:00:00Z');   // Thu 10:00am in New York
const iso = ms => new Date(ms).toISOString();
const limits = (p5, p7) => [
  { kind: 'five_hour', percentUsed: p5, resetsAt: iso(NOW + 3 * 3600e3) },
  { kind: 'seven_day', percentUsed: p7, resetsAt: iso(NOW + 4 * 86400e3) },
];
const row = (o = {}) => plain(usageRow({ rateLimits: limits(42, 61), hasReply: true, nowMs: NOW, columns: 120, hour24: false, tz: TZ, ...o }));

test('wide form: meters and reset times', () => {
  assert.equal(row(), '5h ━━━───── 42% resets 1:00pm | week ━━━━━─── 61% resets Mon 10:00am');
});

test('narrower panes drop words, then meters, then times', () => {
  assert.equal(row({ columns: 64 }), '5h ━━━───── 42% 1:00pm | wk ━━━━━─── 61% Mon 10:00am');
  assert.equal(row({ columns: 44 }), '5h 42% 1:00pm | wk 61% Mon 10:00am');
  assert.equal(row({ columns: 30 }), '5h 42% | wk 61%');
  assert.ok(row({ columns: 10 }).length <= 6);
});

test('every form fits the width', () => {
  for (let c = 1; c <= 140; c++) assert.ok(row({ columns: c }).length <= Math.max(0, c - 4), 'width ' + c);
});

test('24-hour clocks', () => {
  assert.match(row({ hour24: true }), /resets 13:00 \| week .* resets Mon 10:00$/);
});

test('levels: 80% warns, 95% is an error', () => {
  assert.equal(levelOf(79), 'plain');
  assert.equal(levelOf(80), 'warn');
  assert.equal(levelOf(95), 'error');
  const pcs = usageRow({ rateLimits: limits(87, 96), hasReply: true, nowMs: NOW, columns: 120, tz: TZ });
  assert.equal(pcs.find(p => p.text === '87%').tone, 'warn');
  assert.equal(pcs.find(p => p.text === '96%').tone, 'error');
});

test('meter', () => {
  assert.deepEqual(meter(0), { used: '', rest: '─'.repeat(8) });
  assert.deepEqual(meter(100), { used: '━'.repeat(8), rest: '' });
  assert.equal(meter(50).used.length, 4);
});

test('a reset time in the past reads 0% with no time', () => {
  const w = windowsOf([{ kind: 'five_hour', percentUsed: 90, resetsAt: iso(NOW - 1000) }], NOW);
  assert.deepEqual(w.five, { p: 0, at: null });
  assert.equal(w.week, null);
});

test('other kinds and bad values are skipped', () => {
  const w = windowsOf([{ kind: 'spend_limit', percentUsed: 50 }, { kind: 'seven_day', percentUsed: 'x' }, null], NOW);
  assert.deepEqual(w, { five: null, week: null });
  assert.equal(row({ rateLimits: [{ kind: 'seven_day', percentUsed: 12.4 }] }), 'week ━─────── 12%');
});

test('empty states', () => {
  assert.equal(row({ rateLimits: [], hasReply: false }), 'Usage shows after the first reply');
  assert.equal(row({ rateLimits: [], hasReply: true }), 'No usage data from Claude Code');
  assert.equal(row({ rateLimits: [], hasReply: true, columns: 20 }), 'No usage data');
});

test('showsUsage spots a line that already has usage', () => {
  assert.ok(showsUsage('5h 42% resets 4:10pm | week 61% resets Mon 9:00am | Opus 5.5'));
  assert.ok(showsUsage('\x1b[33m5h 87%\x1b[0m | wk 61%'));
  assert.ok(!showsUsage('main* | Opus 5.5 | api-server'));
  assert.ok(!showsUsage(null));
});

test('the command text: windows, local-only note, about link with utm tags', () => {
  const t = usageDetail({ rateLimits: limits(42, 61), hasReply: true, nowMs: NOW, hour24: false, tz: TZ });
  assert.match(t, /^5-hour limit: 42% used, resets today at 1:00pm\nWeekly limit: 61% used, resets Mon at 10:00am\n/);
  assert.match(t, /Nothing is sent\./);
  assert.ok(t.includes(ABOUT_URL));
  assert.equal(ABOUT_URL, 'https://useorpheus.com/?utm_source=claude-mod&utm_medium=plugin&utm_campaign=statusline');
});

test('versions agree', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
  const plugin = JSON.parse(readFileSync(new URL('../.claude-plugin/plugin.json', import.meta.url)));
  const market = JSON.parse(readFileSync(new URL('../.claude-plugin/marketplace.json', import.meta.url)));
  assert.equal(require('../bin/orpheus-statusline.js').VERSION, pkg.version);
  assert.equal(plugin.version, pkg.version);
  assert.equal(market.plugins[0].version, pkg.version);
});

test('the mod has no network or file calls', () => {
  for (const f of ['../hooks/register.tsx', '../hooks/usage-line.mjs']) {
    const s = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.ok(!/\$\.(http|fs|process|model|telemetry)\b/.test(s), f);
    assert.ok(!/\bfetch\(/.test(s), f);
  }
});
