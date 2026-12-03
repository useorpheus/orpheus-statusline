// Pure logic of the usage row: no engine calls, no network, no files. The mod (register.tsx) and the node tests
// (test/usage-line.test.mjs) both import it. It uses the same rules as bin/orpheus-statusline.js.

const METER = 8;   // cells of the small meter
const SEP = ' | ';

function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }

/** 0..100, whole number. */
export function pctOf(v) { return Math.min(100, Math.max(0, Math.round(v))); }

/** 'plain' below 80%, 'warn' from 80%, 'error' from 95% (the same steps as the --color line). */
export function levelOf(p) { return p >= 95 ? 'error' : p >= 80 ? 'warn' : 'plain'; }

/**
 * The 5-hour and weekly windows out of the engine's rate-limit list
 * ({ kind, percentUsed, resetsAt (ISO) }). A window whose reset time has passed reads 0% with no time, as the
 * status-line command does: Claude Code has not sent the new numbers yet.
 */
export function windowsOf(rateLimits, nowMs) {
  const out = { five: null, week: null };
  for (const r of Array.isArray(rateLimits) ? rateLimits : []) {
    if (!r || typeof r !== 'object') continue;
    const slot = r.kind === 'five_hour' ? 'five' : r.kind === 'seven_day' ? 'week' : null;
    const used = num(r.percentUsed);
    if (!slot || used == null) continue;
    const t = typeof r.resetsAt === 'string' ? Date.parse(r.resetsAt) : NaN;
    const at = isFinite(t) && t > 0 ? t : null;
    out[slot] = at != null && at <= nowMs ? { p: 0, at: null } : { p: pctOf(used), at };
  }
  return out;
}

export function systemUses24h() {
  try {
    const o = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions();
    if (o.hourCycle) return o.hourCycle === 'h23' || o.hourCycle === 'h24';
    return o.hour12 === false;
  } catch (e) { return false; }
}

function parts(ms, tz) {
  const o = { hour: 'numeric', minute: '2-digit', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hourCycle: 'h23' };
  if (tz) o.timeZone = tz;
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-US', o).formatToParts(new Date(ms))) p[x.type] = x.value;
  return { h: Number(p.hour) % 24, m: p.minute, d: String(p.weekday).slice(0, 3), ymd: p.year + '-' + p.month + '-' + p.day };
}

/** 4:10pm, or 16:10 on a 24-hour system. */
export function clock(ms, h24, tz) {
  const t = parts(ms, tz);
  if (h24) return String(t.h).padStart(2, '0') + ':' + t.m;
  return ((t.h % 12) || 12) + ':' + t.m + (t.h < 12 ? 'am' : 'pm');
}

/** A small meter: heavy line for the used part, light line for the rest. */
export function meter(p, cells = METER) {
  const full = Math.min(cells, Math.max(0, Math.round((p / 100) * cells)));
  return { used: '━'.repeat(full), rest: '─'.repeat(cells - full) };
}

// A row is a list of pieces { text, tone }; tone: 'plain' | 'dim' | 'warn' | 'error'.
export const plain = pcs => pcs.map(x => x.text).join('');

function join(segs) {
  const out = [];
  segs.filter(s => s && s.length).forEach((s, i) => { if (i) out.push({ text: SEP, tone: 'dim' }); out.push(...s); });
  return out;
}

// form: 'wide' (meter, "resets") | 'medium' (meter, time) | 'short' (time) | 'tiny' (percent only)
function windowSeg(w, label, form, withDay, h24, tz) {
  if (!w) return null;
  const tone = levelOf(w.p);
  const s = [{ text: label + ' ', tone: 'dim' }];
  if (form === 'wide' || form === 'medium') {
    const m = meter(w.p);
    if (m.used) s.push({ text: m.used, tone });
    if (m.rest) s.push({ text: m.rest, tone: 'dim' });
    s.push({ text: ' ', tone: 'plain' });
  }
  s.push({ text: w.p + '%', tone });
  if (w.at && form !== 'tiny') {
    const when = (withDay ? parts(w.at, tz).d + ' ' : '') + clock(w.at, h24, tz);
    s.push({ text: (form === 'wide' ? ' resets ' : ' ') + when, tone: 'dim' });
  }
  return s;
}

/**
 * The usage row for a width. Returns the pieces of the widest form that fits in `columns - 4` (Claude Code keeps
 * a status line 4 columns narrower than the row), or the shortest form cut to fit.
 * @param {{ rateLimits: Array, hasReply: boolean, nowMs: number, columns: number, hour24?: boolean, tz?: string }} o
 */
export function usageRow(o) {
  const budget = Math.max(0, (num(o.columns) || 80) - 4);
  const h24 = o.hour24 != null ? !!o.hour24 : systemUses24h();
  const { five, week } = windowsOf(o.rateLimits, o.nowMs);
  if (!five && !week) {
    const long = o.hasReply ? 'No usage data from Claude Code' : 'Usage shows after the first reply';
    const short = o.hasReply ? 'No usage data' : 'Usage after first reply';
    const text = long.length <= budget ? long : short.length <= budget ? short : short.slice(0, budget);
    return [{ text, tone: 'dim' }];
  }
  let last = null;
  for (const form of ['wide', 'medium', 'short', 'tiny']) {
    last = join([windowSeg(five, '5h', form, false, h24, o.tz), windowSeg(week, form === 'wide' ? 'week' : 'wk', form, true, h24, o.tz)]);
    if (plain(last).length <= budget) return last;
  }
  return [{ text: plain(last).slice(0, budget), tone: 'plain' }];
}

/** True when a status-line text already shows usage (our own command, or another line that does). */
export function showsUsage(text) {
  if (typeof text !== 'string') return false;
  const t = text.replace(/\x1b\[[0-9;]*m/g, '');
  return /\b5h \d{1,3}%/.test(t) || /\b(week|wk) \d{1,3}%/.test(t);
}

function dayWord(ms, nowMs, tz) {
  const a = parts(ms, tz).ymd, b = parts(nowMs, tz).ymd, c = parts(nowMs + 86400000, tz).ymd;
  return a === b ? 'today' : a === c ? 'tomorrow' : parts(ms, tz).d;
}

/** The longer text of the /orpheus-usage command: one line per window, then the about lines. */
export function usageDetail(o) {
  const h24 = o.hour24 != null ? !!o.hour24 : systemUses24h();
  const { five, week } = windowsOf(o.rateLimits, o.nowMs);
  const lines = [];
  const one = (w, name) => {
    if (!w) return;
    const when = w.at ? ', resets ' + dayWord(w.at, o.nowMs, o.tz) + ' at ' + clock(w.at, h24, o.tz) : '';
    lines.push(name + ': ' + w.p + '% used' + when);
  };
  one(five, '5-hour limit');
  one(week, 'Weekly limit');
  if (!lines.length) lines.push(o.hasReply ? 'No usage data from Claude Code. It sends usage for a Claude Pro or Max login.' : 'Usage shows after the first reply.');
  lines.push('');
  lines.push('Read from Claude Code on this computer. Nothing is sent.');
  lines.push(ABOUT);
  return lines.join('\n');
}

export const ABOUT_URL = 'https://useorpheus.com/?utm_source=claude-mod&utm_medium=plugin&utm_campaign=statusline';
export const ABOUT = 'Run many Claude accounts and agents from one board: ' + ABOUT_URL;
