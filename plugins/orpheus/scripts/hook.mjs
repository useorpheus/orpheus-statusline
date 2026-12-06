#!/usr/bin/env node
// The plugin's Claude Code hooks: `question-hook` (PreToolUse and PostToolUse on AskUserQuestion: the question also shows
// on the Orpheus board and phone) and `memory-hook` (SessionStart: the workspace's long-term memory, when it is on).
// Each runs the connector that /orpheus:connect installed, through its wrapper. It never blocks or fails a Claude Code
// action: no wrapper (not connected), an error or a timeout = exit 0 with no output. When `orpheus-connector hooks install`
// already put the same hook in settings.json, that one runs and this one does nothing, so a question is never sent twice.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const EVENTS = { 'question-hook': ['PreToolUse', 'PostToolUse'], 'memory-hook': ['SessionStart'] };
const sub = process.argv[2];
const home = process.env.ORPHEUS_HOOK_HOME || homedir();
const wrapper = join(home, '.local', 'share', 'orpheus-connector', 'bin', 'orpheus-connector');
if (!Object.prototype.hasOwnProperty.call(EVENTS, sub) || !existsSync(wrapper)) process.exit(0);

const ours = new RegExp(`orpheus-connector'?\\s+${sub}\\s*$`);
const dirs = [join(home, '.claude')];
if (process.env.CLAUDE_CONFIG_DIR) dirs.push(process.env.CLAUDE_CONFIG_DIR);
for (const d of dirs) {
  let j; try { j = JSON.parse(readFileSync(join(d, 'settings.json'), 'utf8')); } catch { continue; }
  for (const ev of EVENTS[sub]) {
    const list = j && j.hooks && Array.isArray(j.hooks[ev]) ? j.hooks[ev] : [];
    for (const m of list) for (const h of (m && Array.isArray(m.hooks) ? m.hooks : [])) {
      if (h && h.type === 'command' && ours.test(String(h.command))) process.exit(0);
    }
  }
}

let input = '';
try { input = readFileSync(0, 'utf8'); } catch { /* no stdin */ }
const r = spawnSync(wrapper, [sub], { input, encoding: 'utf8', timeout: 9000 });
if (sub === 'memory-hook' && r.status === 0 && r.stdout) {
  // pass on only the hook answer (an older connector prints its help text for an unknown command)
  const line = r.stdout.trim();
  try {
    const j = JSON.parse(line);
    if (j && j.hookSpecificOutput && j.hookSpecificOutput.hookEventName === 'SessionStart') process.stdout.write(line + '\n');
  } catch { /* not ours */ }
}
process.exit(0);
