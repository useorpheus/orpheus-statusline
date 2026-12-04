#!/usr/bin/env node
// Runs the Orpheus connector (https://useorpheus.com/docs/connector.html) with npx, for /orpheus:connect,
// /orpheus:status and /orpheus:disconnect. It passes on only the subcommands and flags below and adds nothing of its own: no network call,
// no file write, no setting. What the connector itself sends is listed at https://useorpheus.com/security.html.
//
// npx keeps a downloaded tarball under its URL. The download route takes any version-shaped path
// (/dl/connector/latest/<x.y.z>/...) and always serves the current connector, so a path that changes each day
// gets the current release at most one day late, with no version number to keep up to date in this plugin.
import { spawnSync } from 'node:child_process';

const ORIGIN = 'https://useorpheus.com';
const COMMANDS = { start: ['--new', '--no-open'], status: [], uninstall: ['--forget'] };

const [cmd, ...rest] = process.argv.slice(2);
if (!Object.prototype.hasOwnProperty.call(COMMANDS, cmd)) {
  console.error('usage: connector.mjs start [--new] [--no-open] | status | uninstall [--forget]');
  process.exit(2);
}
const flags = rest.filter(a => COMMANDS[cmd].includes(a));
const d = new Date();
const day = `${d.getUTCFullYear() % 100}.${d.getUTCMonth() + 1}.${d.getUTCDate()}`;
const url = `${ORIGIN}/dl/connector/latest/${day}/orpheus-connector.tgz`;
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const r = spawnSync(npx, ['-y', url, cmd, ...flags], { stdio: 'inherit' });
if (r.error) {
  console.error(r.error.code === 'ENOENT' ? 'npx was not found. Install Node.js 18 or newer, then run /orpheus:connect again.' : r.error.message);
  process.exit(1);
}
process.exit(r.status == null ? 1 : r.status);
