// The orpheus plugin (plugins/orpheus): manifests parse, the hooks and the MCP server point at the plugin's own scripts,
// the bundled connector matches its SHA-256, and the hook script never fails or prints without a connected computer.
import test from 'node:test';
import assert from 'node:assert';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, chmodSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugins', 'orpheus');
const json = p => JSON.parse(readFileSync(join(root, p), 'utf8'));

test('manifests: plugin.json and the marketplace agree on the version', () => {
  const p = json('.claude-plugin/plugin.json');
  const m = JSON.parse(readFileSync(join(root, '..', '..', '.claude-plugin', 'marketplace.json'), 'utf8'));
  assert.strictEqual(m.plugins.find(x => x.name === 'orpheus').version, p.version);
});

test('hooks.json and .mcp.json run only the plugin scripts', () => {
  const h = json('hooks/hooks.json').hooks;
  assert.deepStrictEqual(Object.keys(h).sort(), ['PostToolUse', 'PreToolUse', 'SessionStart']);
  for (const ev of Object.keys(h)) for (const m of h[ev]) for (const x of m.hooks) assert.match(x.command, /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/hook\.mjs" (question|memory)-hook$/);
  const s = json('.mcp.json').mcpServers.orpheus;
  assert.deepStrictEqual(s, { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/scripts/connector.mjs', 'mcp'] });
});

test('the bundled connector matches the SHA-256 in connector.mjs', () => {
  const src = readFileSync(join(root, 'scripts', 'connector.mjs'), 'utf8');
  const v = src.match(/const VERSION = '([\d.]+)'/)[1], sum = src.match(/const SHA256 = '([0-9a-f]{64})'/)[1];
  assert.strictEqual(createHash('sha256').update(readFileSync(join(root, 'vendor', `orpheus-connector-${v}.tgz`))).digest('hex'), sum);
});

const hook = (sub, home, input = '{}') => spawnSync(process.execPath, [join(root, 'scripts', 'hook.mjs'), sub], { input, encoding: 'utf8', env: { ...process.env, ORPHEUS_HOOK_HOME: home, CLAUDE_CONFIG_DIR: '' } });

test('hook: no connector = exit 0, no output; an unknown name = exit 0', () => {
  const home = mkdtempSync(join(tmpdir(), 'orph-hook-'));
  for (const sub of ['question-hook', 'memory-hook', 'rm']) { const r = hook(sub, home); assert.strictEqual(r.status, 0); assert.strictEqual(r.stdout, ''); }
});

test('hook: passes only a SessionStart answer; steps aside when settings.json has the same hook', () => {
  const home = mkdtempSync(join(tmpdir(), 'orph-hook-'));
  const bin = join(home, '.local', 'share', 'orpheus-connector', 'bin'); mkdirSync(bin, { recursive: true });
  const w = join(bin, 'orpheus-connector');
  const out = JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: 'memo' } });
  writeFileSync(w, `#!/bin/sh\ncat >/dev/null\n[ "$1" = memory-hook ] && echo '${out}'\nexit 0\n`); chmodSync(w, 0o755);
  assert.strictEqual(hook('memory-hook', home).stdout.trim(), out);
  writeFileSync(w, '#!/bin/sh\necho "orpheus-connector help text"\nexit 1\n'); chmodSync(w, 0o755);
  assert.strictEqual(hook('memory-hook', home).stdout, '');   // an older connector's help text is not passed on
  writeFileSync(w, `#!/bin/sh\necho '${out}'\n`); chmodSync(w, 0o755);
  mkdirSync(join(home, '.claude'));
  writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({ hooks: { SessionStart: [{ matcher: 'startup', hooks: [{ type: 'command', command: `'${w}' memory-hook` }] }] } }));
  assert.strictEqual(hook('memory-hook', home).stdout, '');
});
