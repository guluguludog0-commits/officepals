#!/usr/bin/env node
// node bin/officepals.mjs [install | uninstall | status] [--port N] [--no-open] [--demo]
import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

import { areHooksInstalled, hasLegacyHooks, installHooks, SettingsError, uninstallHooks } from '../src/install.mjs';
import { claudeSettingsPath, codexHome, codexHooksPath, DEFAULT_PORT, homeDir, legacyHomeDir, nodePathFile, statsFile } from '../src/paths.mjs';
import { startServer } from '../src/server.mjs';

const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf-8'));
const webDir = fileURLToPath(new URL('../web/', import.meta.url));

const HELP = `officepals ${pkg.version} — a cozy 3D office for your AI coding agents

Usage:
  node bin/officepals.mjs              start the office (asks to install hooks the first time)
  node bin/officepals.mjs install      add officepals' hooks to ~/.claude/settings.json
                               (and ~/.codex/hooks.json when Codex is installed)
  node bin/officepals.mjs uninstall    remove them again (nothing else is touched)
  node bin/officepals.mjs status       show whether the hooks are installed

Options:
  --port <n>    port to listen on (default ${DEFAULT_PORT})
  --no-open     don't open the browser
  --demo        open the office with scripted demo agents
  --verbose     print every hook event
  --home <dir>  keep officepals' files here instead of ~/.officepals
  -h, --help    show this help`;

function parse(argv) {
  const args = { cmd: 'start', port: DEFAULT_PORT, open: true, demo: false, verbose: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['install', 'uninstall', 'status', 'start'].includes(a)) args.cmd = a;
    else if (a === '--port') args.port = Number(argv[++i]);
    else if (a === '--no-open') args.open = false;
    else if (a === '--demo') args.demo = true;
    else if (a === '--verbose') args.verbose = true;
    else if (a === '--home') process.env.OFFICEPALS_HOME = argv[++i];
    else if (a === '-h' || a === '--help') args.cmd = 'help';
    else if (a === '-v' || a === '--version') args.cmd = 'version';
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (!Number.isInteger(args.port) || args.port < 1 || args.port > 65535) throw new Error('--port must be 1-65535');
  return args;
}

function openBrowser(url) {
  const [cmd, args] =
    process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  execFile(cmd, args, () => {});
}

/** Codex is on this machine (its folder exists). */
const hasCodex = () => fs.existsSync(codexHome());

const DISCLOSURE = () => `
officepals needs Claude Code hooks to see what your agents are doing.
It will add entries to ${claudeSettingsPath()}${hasCodex() ? `
and, for Codex, to ${codexHooksPath()}` : ''}:
  • your existing settings and hooks are kept; a one-time backup is saved
  • events stay on this machine and carry only ids, tool names and short
    labels (a file's name, a host) — never prompts, code or command lines
  • the hooks run in the background and never slow Claude Code down
  • undo any time with: node bin/officepals.mjs uninstall
`;

async function confirm(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(question)).trim().toLowerCase();
  rl.close();
  return answer === '' || answer === 'y' || answer === 'yes';
}

const CODEX_TRUST = `  Codex asks you to trust new hooks once: run /hooks in the Codex CLI, or open
  Settings → Hooks in the Codex app, and trust the officepals entries.`;

function doInstall() {
  const { added, backup } = installHooks();
  console.log(added > 0 ? `✓ Claude Code hooks installed (backup: ${backup})` : '✓ Claude Code hooks were already installed');
  if (hasCodex()) {
    const codex = installHooks({ provider: 'codex' });
    console.log(codex.added > 0 ? `✓ Codex hooks installed (backup: ${codex.backup})` : '✓ Codex hooks were already installed');
    if (codex.added > 0) console.log(CODEX_TRUST);
  }
  console.log('  Sessions started from now on will appear in the office.');
}

/** Note which Node runs the office: the hook launcher runs the relay with it
 *  (the Mac app's own Node, or this one), whatever PATH an agent has. */
function rememberNode() {
  fs.mkdirSync(homeDir(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(nodePathFile(), process.execPath + '\n', { mode: 0o644 });
}

/**
 * Hooks from earlier versions are swapped for the current ones (Claude Code,
 * and Codex if it had them): cozy-agents' (this project's earlier name), and
 * the `node relay.mjs` ones from before the launcher. cozy-agents' daily
 * stats are copied over; its folder is left as it was.
 */
function migrateFromCozyAgents() {
  let moved = false;
  const wasCozy = [claudeSettingsPath(), codexHooksPath()].some((f) => {
    try {
      return fs.readFileSync(f, 'utf-8').includes('.cozy-agents');
    } catch {
      return false;
    }
  });
  if (hasLegacyHooks() && !areHooksInstalled()) {
    installHooks();
    moved = true;
  }
  if (hasLegacyHooks(codexHooksPath(), 'codex') && !areHooksInstalled(codexHooksPath(), undefined, 'codex')) {
    installHooks({ provider: 'codex' });
    moved = true;
  }
  const oldStats = path.join(legacyHomeDir(), 'stats.json');
  if (!fs.existsSync(statsFile()) && fs.existsSync(oldStats)) {
    fs.mkdirSync(path.dirname(statsFile()), { recursive: true, mode: 0o700 });
    fs.copyFileSync(oldStats, statsFile());
    moved = true;
  }
  if (moved) {
    console.log(wasCozy ? '✓ cozy-agents is now officepals: moved your hooks and stats over.' : '✓ Updated your hooks to this version.');
    if (fs.existsSync(codexHome())) console.log(CODEX_TRUST);
  }
}

async function start(args) {
  rememberNode();
  migrateFromCozyAgents();
  if (areHooksInstalled()) {
    // Keep an earlier install current: refresh the relay script and add any
    // hook events newer versions listen to (nothing else is touched).
    const { added } = installHooks();
    if (added > 0) console.log(`✓ Updated the hooks (${added} new event${added > 1 ? 's' : ''}).`);
    if (areHooksInstalled(codexHooksPath(), undefined, 'codex')) installHooks({ provider: 'codex' });
    else if (hasCodex()) console.log('Codex found: run `node bin/officepals.mjs install` to bring Codex sessions into the office too.');
  } else {
    if (process.stdin.isTTY) {
      console.log(DISCLOSURE());
      if (await confirm('Install the hooks now? [Y/n] ')) doInstall();
      else console.log('Skipped. The office will stay empty until you run: node bin/officepals.mjs install\n');
    } else {
      console.log('Hooks are not installed yet. Run: node bin/officepals.mjs install');
    }
  }

  let srv;
  try {
    srv = await startServer({
      port: args.port,
      webDir,
      log: args.verbose ? (m) => console.log(`  · ${m}`) : () => {},
    });
  } catch (err) {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${args.port} is busy — is officepals already running? Try --port ${args.port + 1}.`);
      process.exit(1);
    }
    throw err;
  }
  const url = `http://127.0.0.1:${srv.port}/${args.demo ? '?demo' : ''}`;
  console.log(`\n🏢 officepals is running at ${url}\n   Press Ctrl+C to stop.\n`);
  if (args.open) openBrowser(url);

  const stop = async () => {
    await srv.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  // Started by the Mac app: stop when the app is gone, however it went.
  const parent = Number(process.env.OFFICEPALS_PARENT_PID);
  if (Number.isInteger(parent) && parent > 1) {
    setInterval(() => {
      try {
        process.kill(parent, 0);
      } catch (err) {
        if (err.code === 'ESRCH') stop();
      }
    }, 2000).unref();
  }
}

async function main() {
  let args;
  try {
    args = parse(process.argv.slice(2));
  } catch (err) {
    console.error(err.message + '\n\n' + HELP);
    process.exit(1);
  }
  try {
    if (args.cmd === 'help') console.log(HELP);
    else if (args.cmd === 'version') console.log(pkg.version);
    else if (args.cmd === 'install') {
      rememberNode();
      migrateFromCozyAgents();
      doInstall();
    }
    else if (args.cmd === 'uninstall') {
      const removed = uninstallHooks().removed + uninstallHooks({ provider: 'codex' }).removed;
      console.log(removed > 0 ? `✓ Removed ${removed} officepals hook entries.` : 'Nothing to remove.');
    } else if (args.cmd === 'status') {
      console.log(areHooksInstalled() ? '✓ Claude Code hooks are installed.' : '✗ Claude Code hooks are not installed. Run: node bin/officepals.mjs install');
      if (hasCodex()) {
        console.log(areHooksInstalled(codexHooksPath(), undefined, 'codex')
          ? '✓ Codex hooks are installed (trust them in Codex: /hooks, or Settings → Hooks).'
          : '✗ Codex hooks are not installed. Run: node bin/officepals.mjs install');
      }
    } else await start(args);
  } catch (err) {
    if (err instanceof SettingsError) {
      console.error(`✗ ${err.message}`);
      process.exit(1);
    }
    throw err;
  }
}

main();
