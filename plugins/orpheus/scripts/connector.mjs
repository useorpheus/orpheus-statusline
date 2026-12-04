#!/usr/bin/env node
// Runs the Orpheus connector (https://useorpheus.com/docs/connector.html) for /orpheus:connect, /orpheus:status and
// /orpheus:disconnect. It passes on only the subcommands and flags below and adds nothing of its own: no network call,
// no file write, no setting. What the connector itself sends is listed at https://useorpheus.com/security.html.
//
// The connector is vendored in this plugin (vendor/, MIT, the same package as useorpheus.com/dl/connector/), so a
// plugin pinned to a commit runs exactly the code of that commit. Before it runs, its SHA-256 is checked against the
// value below; a changed file stops here. A new connector release comes with a new commit of this plugin.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const VERSION = '0.1.37';
const SHA256 = '6b7a00e8edf6801f4cab2b9c0668478c0a53491770d98b46db40d41ec301c714';
const COMMANDS = { start: ['--new', '--no-open'], status: [], uninstall: ['--forget'] };

const [cmd, ...rest] = process.argv.slice(2);
if (!Object.prototype.hasOwnProperty.call(COMMANDS, cmd)) {
  console.error('usage: connector.mjs start [--new] [--no-open] | status | uninstall [--forget]');
  process.exit(2);
}
const flags = rest.filter(a => COMMANDS[cmd].includes(a));
const tgz = fileURLToPath(new URL(`../vendor/orpheus-connector-${VERSION}.tgz`, import.meta.url));
let sum = '';
try { sum = createHash('sha256').update(readFileSync(tgz)).digest('hex'); } catch (e) { /* reported below */ }
if (sum !== SHA256) {
  console.error(`The bundled connector ${VERSION} is missing or changed (SHA-256 check failed). Reinstall the plugin: /plugin install orpheus --marketplace useorpheus/orpheus-statusline`);
  process.exit(1);
}
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const r = spawnSync(npx, ['-y', '--package', tgz, '--', 'orpheus-connector', cmd, ...flags], { stdio: 'inherit' });
if (r.error) {
  console.error(r.error.code === 'ENOENT' ? 'npx was not found. Install Node.js 18 or newer, then run /orpheus:connect again.' : r.error.message);
  process.exit(1);
}
process.exit(r.status == null ? 1 : r.status);
