#!/usr/bin/env node
'use strict';
// orpheus-statusline: a Claude Code status line with the 5-hour and weekly usage of this Claude account.
// It reads only the JSON Claude Code passes on stdin and prints one line. When it runs it makes no network request,
// opens no transcript and writes no file. Format: design/STATUSLINE.md section 2.
// Commands: (none) = print the line from stdin JSON [--color] [--compact]; install [--color] [--compact] [--replace] [--dir D];
//   uninstall [--dir D]; preview.
const fs = require('fs'), path = require('path'), os = require('os');

const VERSION = '0.3.0';   // the same as package.json (test/usage-line.test.mjs checks it)
const SCRIPT_NAME = 'orpheus-statusline.js';
const STATE_NAME = 'orpheus-statusline.state.json';
const NPX = 'npx -y https://useorpheus.com/dl/statusline/orpheus-statusline.tgz';
const SEP = ' | ';
const CAP = { standard: 78, compact: 46 };   // never longer, whatever the width

function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
function pctOf(v) { return Math.min(100, Math.max(0, Math.round(v))); }
function cut(s, max) { return s.length <= max ? s : (max <= 2 ? s.slice(0, max) : s.slice(0, max - 2).trimEnd() + '..'); }

// The hour cycle of the system locale: 24-hour clocks print 16:10, 12-hour clocks 4:10pm.
function systemUses24h() {
  try {
    const o = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions();
    if (o.hourCycle) return o.hourCycle === 'h23' || o.hourCycle === 'h24';
    return o.hour12 === false;
  } catch (e) { return false; }
}

// Hour, minute and English weekday of a Unix time (seconds) in the local zone (or opts.tz).
function parts(tsS, tz) {
  const o = { hour: 'numeric', minute: '2-digit', weekday: 'short', hourCycle: 'h23' };
  if (tz) o.timeZone = tz;
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-US', o).formatToParts(new Date(tsS * 1000))) p[x.type] = x.value;
  return { h: Number(p.hour) % 24, m: p.minute, d: String(p.weekday).slice(0, 3) };
}
function clock(tsS, h24, tz) {
  const t = parts(tsS, tz);
  if (h24) return String(t.h).padStart(2, '0') + ':' + t.m;
  return ((t.h % 12) || 12) + ':' + t.m + (t.h < 12 ? 'am' : 'pm');
}

// One window of rate_limits: null when it is not in the data. A reset time in the past = 0% and no reset time
// (Claude Code has not sent the new numbers yet).
function windowOf(w, nowS) {
  if (!w || typeof w !== 'object') return null;
  const used = num(w.used_percentage);
  if (used == null) return null;
  const at = num(w.resets_at);
  if (at != null && at <= nowS) return { p: 0, at: null };
  return { p: pctOf(used), at: at != null && at > 0 ? at : null };
}

// A line is a list of pieces [text, kind]; kind: 'pct' (colored by value), 'dim' (separators, "resets", times), '' (plain).
const plain = pcs => pcs.map(x => x[0]).join('');
function paint(pcs) {
  return pcs.map(([t, k, v]) => {
    if (k === 'dim') return '\x1b[2m' + t + '\x1b[0m';
    if (k === 'pct' && v >= 95) return '\x1b[31m' + t + '\x1b[0m';
    if (k === 'pct' && v >= 80) return '\x1b[33m' + t + '\x1b[0m';
    return t;
  }).join('');
}
function join(segs) {
  const out = [];
  segs.filter(s => s && s.length).forEach((s, i) => { if (i) out.push([SEP, 'dim']); out.push(...s); });
  return out;
}

// form: 'standard' | 'compact' | 'nomodel' | 'pct'
function usageSegs(five, week, form, h24, tz) {
  const segs = [];
  const one = (w, long, short, withDay) => {
    if (!w) return;
    const s = [[(form === 'standard' ? long : short) + ' ' + w.p + '%', 'pct', w.p]];
    if (w.at && form !== 'pct') {
      const when = (withDay ? parts(w.at, tz).d + ' ' : '') + clock(w.at, h24, tz);
      s.push([form === 'standard' ? ' resets ' + when : ' ' + when, 'dim']);
    }
    segs.push(s);
  };
  one(five, '5h', '5h', false);
  one(week, 'week', 'wk', true);
  return segs;
}

// Decides between the two "no numbers" states. Claude Code sends rate_limits from the first reply of a session on, and
// only for a Claude subscription login. So: no usage windows, and no sign of a reply yet (no context_window.current_usage,
// no tokens counted, no cost) = "before the first reply". No usage windows after a reply = "no usage data" (an API key
// login or a Claude Code version that does not send them).
function hadReply(j) {
  const cw = j.context_window, cost = j.cost;
  if (cw && typeof cw === 'object') {
    if (cw.current_usage && typeof cw.current_usage === 'object') return true;
    if ((num(cw.total_input_tokens) || 0) + (num(cw.total_output_tokens) || 0) > 0) return true;
  }
  return !!(cost && typeof cost === 'object' && (num(cost.total_cost_usd) || 0) > 0);
}

function folderOf(j) {
  const d = (j.workspace && typeof j.workspace === 'object' && (j.workspace.current_dir || j.workspace.project_dir)) || j.cwd;
  if (!d || typeof d !== 'string') return null;
  const n = path.resolve(d);
  try { if (n === path.resolve(os.homedir())) return '~'; } catch (e) { /* no home folder */ }
  return path.basename(n) || n;
}

function render(input, opts) {
  opts = opts || {};
  const nowS = Math.floor((opts.now != null ? opts.now : Date.now()) / 1000);
  const cols = num(opts.columns) || 80, tz = opts.tz;
  const h24 = opts.hour24 != null ? !!opts.hour24 : systemUses24h();
  const j = input && typeof input === 'object' ? input : {};
  const rl = j.rate_limits && typeof j.rate_limits === 'object' ? j.rate_limits : {};
  const five = windowOf(rl.five_hour, nowS), week = windowOf(rl.seven_day, nowS);
  const model = j.model && typeof j.model === 'object' && typeof j.model.display_name === 'string' ? j.model.display_name.trim() : '';
  const folder = folderOf(j);
  const noData = !five && !week;
  const first = noData && !hadReply(j);
  const budget = Math.max(0, cols - 4);   // Claude Code: keep the line at least 4 columns narrower than the terminal

  const build = form => {
    const max = Math.min(form === 'standard' ? CAP.standard : CAP.compact, budget);
    const lead = noData
      ? [[[form === 'standard' ? (first ? 'usage shows after the first reply' : 'no usage data from Claude Code') : (first ? 'usage after first reply' : 'no usage data'), '']]]
      : usageSegs(five, week, form, h24, tz);
    const segs = lead.slice();
    if (model && form === 'standard') segs.push([[cut(model, 14), '']]);
    if (model && form === 'compact') segs.push([[cut(model.split(/\s+/)[0], 6), '']]);
    if (folder && form === 'standard') {
      const room = max - plain(join(segs)).length - SEP.length;
      if (room >= 6) segs.push([[cut(folder, room), '']]);
    }
    return { pcs: join(segs), max };
  };
  let forms = cols >= 80 ? ['standard', 'compact', 'nomodel', 'pct'] : cols >= 48 ? ['compact', 'nomodel', 'pct'] : cols >= 39 ? ['nomodel', 'pct'] : ['pct'];
  if (opts.compact) forms = forms.filter(f => f !== 'standard');
  let last = null;
  for (const f of forms) {
    last = build(f);
    if (plain(last.pcs).length <= last.max) return opts.color ? paint(last.pcs) : plain(last.pcs);
  }
  return cut(plain(last.pcs), budget);   // a very narrow pane: the shortest form, cut
}

// Width: Claude Code sets COLUMNS for a status-line command, so that comes first; then a terminal on stdout or stderr;
// then 80. (A status line's stdout is a pipe, so it is the COLUMNS value in practice.)
function columns(env) {
  const c = parseInt(env.COLUMNS, 10);
  if (c > 0) return c;
  for (const s of [process.stdout, process.stderr]) if (s && s.isTTY && s.columns > 0) return s.columns;
  return 80;
}

function configDir(args) {
  const i = args.indexOf('--dir');
  if (i >= 0 && args[i + 1]) return path.resolve(args[i + 1].replace(/^~(?=$|\/)/, os.homedir()));
  return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}
function tilde(p) { const h = os.homedir(); return h && (p === h || p.startsWith(h + path.sep)) ? '~' + p.slice(h.length) : p; }
function readJson(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
function writeAtomic(p, text) { const t = p + '.tmp-' + process.pid; fs.writeFileSync(t, text); fs.renameSync(t, p); }
function nodeOk(log) {
  if (Number(process.versions.node.split('.')[0]) >= 18) return true;
  log('Node.js 18 or newer is needed. You have ' + process.versions.node + '. Nothing changed.');
  return false;
}

function install(args, log) {
  if (!nodeOk(log)) return 1;
  const dir = configDir(args), settingsP = path.join(dir, 'settings.json');
  let settings;
  try { settings = readJson(settingsP); } catch (e) { log('Could not read ' + tilde(settingsP) + ' (it is not valid JSON). Nothing changed.'); return 1; }
  const existed = settings != null;
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) settings = {};
  const cur = settings.statusLine;
  const ours = !!(cur && typeof cur.command === 'string' && cur.command.includes(SCRIPT_NAME));
  if (cur && !ours && !args.includes('--replace')) {
    log('You already have a status line: ' + cut(typeof cur.command === 'string' ? cur.command : JSON.stringify(cur), 60));
    log('Nothing changed. To use this one, run the same command with --replace.');
    log('Your current line stays in the backup, and uninstall puts it back.');
    return 2;
  }
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, SCRIPT_NAME);
  // Color and compact are flags of the statusLine command, so the line itself never reads a settings file.
  const command = 'node "' + dest + '"' + (args.includes('--color') ? ' --color' : '') + (args.includes('--compact') ? ' --compact' : '');
  fs.copyFileSync(__filename, dest);
  fs.chmodSync(dest, 0o755);
  log('Orpheus status line ' + VERSION);
  const backupP = settingsP + '.orpheus-backup';
  if (existed && !(ours && fs.existsSync(backupP))) {   // a second install keeps the first backup (the settings before us)
    fs.copyFileSync(settingsP, backupP);
    log('Saved a backup: ' + tilde(backupP));
  }
  if (cur && !ours) writeAtomic(path.join(dir, STATE_NAME), JSON.stringify({ previous: cur }, null, 2) + '\n');
  settings.statusLine = { type: 'command', command, padding: 0 };
  writeAtomic(settingsP, JSON.stringify(settings, null, 2) + '\n');
  log('Added the line: statusLine in ' + tilde(settingsP));
  log('Open Claude Code. Usage shows after the first reply.');
  log('');
  log('Remove it: ' + NPX + ' uninstall');
  log('More than one Claude account? Orpheus puts all of them on one board: https://useorpheus.com/?utm_source=statusline');
  return 0;
}

function uninstall(args, log) {
  const dir = configDir(args), settingsP = path.join(dir, 'settings.json'), stateP = path.join(dir, STATE_NAME);
  let settings;
  try { settings = readJson(settingsP); } catch (e) { log('Could not read ' + tilde(settingsP) + ' (it is not valid JSON). Nothing changed.'); return 1; }
  const cur = settings && settings.statusLine;
  if (!cur || typeof cur.command !== 'string' || !cur.command.includes(SCRIPT_NAME)) {
    log('The Orpheus status line is not in ' + tilde(settingsP) + '. Nothing changed.');
    return 0;
  }
  let state = null; try { state = readJson(stateP); } catch (e) { state = null; }
  if (state && state.previous) settings.statusLine = state.previous; else delete settings.statusLine;
  writeAtomic(settingsP, JSON.stringify(settings, null, 2) + '\n');
  for (const p of [path.join(dir, SCRIPT_NAME), stateP]) { try { fs.unlinkSync(p); } catch (e) { /* already gone */ } }
  log('Removed the status line from ' + tilde(settingsP) + '.');
  if (state && state.previous) log('Put back the status line you had before.');
  return 0;
}

function main() {
  const args = process.argv.slice(2), cmd = args[0];
  const log = s => process.stdout.write(s + '\n');
  const color = args.includes('--color') && !process.env.NO_COLOR;   // off by default; NO_COLOR wins (no-color.org)
  const compact = args.includes('--compact');
  if (cmd === 'install') process.exit(install(args, log));
  if (cmd === 'uninstall') process.exit(uninstall(args, log));
  if (cmd === 'preview') {
    const now = Math.floor(Date.now() / 1000);
    log(render({ model: { display_name: 'Opus 5.5' }, workspace: { current_dir: process.cwd() }, context_window: { current_usage: {} },
      rate_limits: { five_hour: { used_percentage: 42, resets_at: now + 3 * 3600 }, seven_day: { used_percentage: 61, resets_at: now + 4 * 86400 } } },
      { columns: columns(process.env), color, compact }));
    return;
  }
  if (cmd === '--help' || cmd === 'help') {
    log('orpheus-statusline ' + VERSION);
    log('  install [--color] [--compact] [--replace] [--dir D]   add the status line to Claude Code');
    log('  uninstall [--dir D]                                  remove it and put back the line you had before');
    log('  preview [--color] [--compact]                        print an example line');
    return;
  }
  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', d => { if (buf.length < 1e6) buf += d; });
  process.stdin.on('end', () => {
    let j;
    try { j = JSON.parse(buf); } catch (e) { process.stdout.write('\n'); return; }   // not JSON: an empty line, exit 0
    let line = '';
    try { line = render(j, { columns: columns(process.env), color, compact }); } catch (e) { line = ''; }
    process.stdout.write(line + '\n');
  });
}

if (require.main === module) main();
module.exports = { render, install, uninstall, clock, VERSION };
