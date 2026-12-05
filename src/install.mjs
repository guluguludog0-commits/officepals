// Install / uninstall officepals' hook entries in ~/.claude/settings.json
// (Claude Code) and ~/.codex/hooks.json (Codex: same format, its own events).
//
// - Never rewrites what it doesn't own: other hooks and settings are kept
//   as they are, and an unreadable or oddly shaped file aborts the change.
// - A one-time backup (settings.json.officepals.backup) is made before the
//   first change.
// - Our entries run the relay script asynchronously, so Claude Code never
//   waits on the office.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import { claudeSettingsPath, codexHooksPath, hookScriptPath } from './paths.mjs';

export const HOOK_EVENTS = [
  'SessionStart',
  'SessionEnd',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'PermissionRequest',
  'Notification',
  'Stop',
  'SubagentStart',
  'SubagentStop',
  'TaskCreated',
  'TaskCompleted',
];
/** The events Codex sends (it has no Notification or Task events). */
export const CODEX_EVENTS = ['SessionStart', 'SessionEnd', 'UserPromptSubmit', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'Stop', 'SubagentStart', 'SubagentStop'];
const EVENTS = { claude: HOOK_EVENTS, codex: CODEX_EVENTS };
const fileFor = (provider) => (provider === 'codex' ? codexHooksPath() : claudeSettingsPath());

export const BACKUP_SUFFIX = '.officepals.backup';
// On macOS and Linux the hook runs a small launcher next to the relay
// (hooks/run-relay). It starts the relay with the Node the office last ran
// with (~/.officepals/node-path: the CLI's, or the Mac app's own), else `node`
// on PATH — so agents whose PATH has no node still reach the office, and the
// command stays the same whoever installed it (Codex trusts hooks by command).
// The Windows installer supplies an absolute path to its bundled node.exe.
const IS_WIN = (platform) => platform === 'win32';
const suffix = (provider) => (provider === 'codex' ? ' codex' : '');
const pattern = (file, provider) => new RegExp(`[\\\\/]\\.officepals[\\\\/]hooks[\\\\/]${file.replace('.', '\\.')}"?${suffix(provider)}$`);
/** Our entries in the default ~/.officepals location, for this platform. */
const currentPattern = (provider, platform = process.platform) => pattern(IS_WIN(platform) ? 'relay.mjs' : 'run-relay', provider);
// Entries from earlier versions: replaced on install, removed on uninstall.
// cozy-agents (this project's earlier name), and `node ".../relay.mjs"`
// commands from before the launcher (on macOS and Linux).
const stalePatterns = (provider, platform = process.platform) => [
  new RegExp(`[\\\\/]\\.cozy-agents[\\\\/]hooks[\\\\/]claude-hook\\.mjs"?${suffix(provider)}$`),
  ...(IS_WIN(platform) ? [] : [pattern('relay.mjs', provider)]),
];
const isLegacy = (h, provider = 'claude') =>
  h && typeof h.command === 'string' && stalePatterns(provider).some((re) => re.test(h.command.trim()));

/** The launcher script, written next to the relay (macOS and Linux). */
export const LAUNCHER = `#!/bin/sh
# officepals hook launcher: runs the relay with the Node the office last ran
# with (../node-path), else node on PATH. With no Node it does nothing.
DIR="$(cd "$(dirname "$0")" && pwd)"
NODE="$(cat "$DIR/../node-path" 2>/dev/null)"
[ -x "$NODE" ] || NODE="$(command -v node 2>/dev/null)"
[ -n "$NODE" ] || exit 0
exec "$NODE" "$DIR/relay.mjs" "$@"
`;
export const launcherFor = (script) => path.join(path.dirname(script), 'run-relay');

const forward = (file) => file.split(path.win32.sep).join('/');
const windowsRelayArgs = (script, provider) => `"${forward(script)}"${suffix(provider)}`;
const windowsHookPrefix = 'powershell.exe -NoLogo -NoProfile -NonInteractive -EncodedCommand ';
const windowsHookMarker = '# OfficePals Windows relay ';
const psString = (value) => `'${value.replaceAll("'", "''")}'`;

/** Use an unquoted outer command on Windows. Codex and Claude Code can
 * dispatch the command through different shells, with different quote rules.
 * Pump the raw input to Node without re-encoding the hook's JSON. */
export function commandFor(script, platform = process.platform, provider = 'claude', node = null) {
  if (!IS_WIN(platform)) return `"${launcherFor(script)}"${suffix(provider)}`;
  const args = windowsRelayArgs(script, provider);
  if (!node) return `node ${args}`;
  const launch = [
    windowsHookMarker + args,
    '$info = New-Object System.Diagnostics.ProcessStartInfo',
    `$info.FileName = ${psString(forward(node))}`,
    `$info.Arguments = ${psString(args)}`,
    '$info.UseShellExecute = $false',
    '$info.CreateNoWindow = $true',
    '$info.RedirectStandardInput = $true',
    '$process = [System.Diagnostics.Process]::Start($info)',
    'try { [Console]::OpenStandardInput().CopyTo($process.StandardInput.BaseStream) }',
    'finally { $process.StandardInput.Close() }',
    '$process.WaitForExit()',
    'exit $process.ExitCode',
  ].join('\r\n');
  return windowsHookPrefix + Buffer.from(launch, 'utf16le').toString('base64');
}

function windowsHookArgs(command) {
  if (!command.startsWith(windowsHookPrefix)) return null;
  const payload = command.slice(windowsHookPrefix.length);
  const line = Buffer.from(payload, 'base64').toString('utf16le').split('\r\n', 1)[0];
  return line.startsWith(windowsHookMarker) ? line.slice(windowsHookMarker.length) : null;
}

/** Recognize the installed command and previous OfficePals commands. */
function isOurs(hook, script, provider = 'claude') {
  if (!hook || typeof hook.command !== 'string') return false;
  const command = hook.command.trim();
  if (command === commandFor(script, undefined, provider) || currentPattern(provider).test(command)) return true;
  if (!IS_WIN(process.platform)) return false;
  const args = windowsHookArgs(command);
  return args !== null && (args === windowsRelayArgs(script, provider) || currentPattern(provider).test(args));
}

export class SettingsError extends Error {}

function readSettings(file) {
  if (!fs.existsSync(file)) return {};
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    throw new SettingsError(`${file} isn't valid JSON — fix it first; nothing was changed.`);
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new SettingsError(`${file} isn't a JSON object — nothing was changed.`);
  }
  if (data.hooks !== undefined && (typeof data.hooks !== 'object' || data.hooks === null || Array.isArray(data.hooks))) {
    throw new SettingsError(`"hooks" in ${file} isn't an object — nothing was changed.`);
  }
  return data;
}

function writeSettings(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const mode = fs.existsSync(file) ? fs.statSync(file).mode & 0o777 : 0o600;
  const tmp = `${file}.officepals.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { mode });
  replaceFile(tmp, file);
}

/** Move tmp over file. On Windows a rename fails while another program (an
 *  editor, a virus scanner) has the file open, so retry, then copy over it. */
function replaceFile(tmp, file) {
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(tmp, file);
      return;
    } catch (err) {
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(err.code)) throw err;
      if (attempt < 5) {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50 * (attempt + 1)); // brief pause
        continue;
      }
      fs.copyFileSync(tmp, file);
      fs.unlinkSync(tmp);
      return;
    }
  }
}

/** Hooks left by an earlier version (cozy-agents, or the pre-launcher command). */
export function hasLegacyHooks(file = claudeSettingsPath(), provider = 'claude') {
  let data;
  try {
    data = readSettings(file);
  } catch {
    return false;
  }
  return Object.values(data.hooks ?? {}).some(
    (groups) => Array.isArray(groups) && groups.some((g) => g?.hooks?.some?.((h) => isLegacy(h, provider))),
  );
}

export function areHooksInstalled(file = claudeSettingsPath(), script = hookScriptPath(), provider = 'claude') {
  let data;
  try {
    data = readSettings(file);
  } catch {
    return false;
  }
  return Object.values(data.hooks ?? {}).some(
    (groups) => Array.isArray(groups) && groups.some((g) => g?.hooks?.some?.((h) => isOurs(h, script, provider))),
  );
}

/** Read the on-disk setup without installing, migrating or trusting hooks. */
export function hookSetup(provider, file = fileFor(provider), script = hookScriptPath()) {
  let settings;
  try {
    settings = readSettings(file);
  } catch {
    return 'invalid';
  }
  if (settings.disableAllHooks === true) return 'disabled';
  const events = EVENTS[provider];
  let count = 0;
  for (const event of events) {
    const groups = settings.hooks?.[event] ?? [];
    if (!Array.isArray(groups)) return 'invalid';
    if (groups.some(g => Array.isArray(g?.hooks) && g.hooks.some(h => h?.type === 'command' && isOurs(h, script, provider)))) count++;
  }
  if (!count) return 'missing';
  if (count < events.length) return 'partial';
  try {
    fs.accessSync(script, fs.constants.R_OK);
    if (!IS_WIN(process.platform)) fs.accessSync(launcherFor(script), fs.constants.X_OK);
  } catch {
    return 'partial';
  }
  return 'configured';
}

export function installHooks({ provider = 'claude', file = fileFor(provider), script = hookScriptPath(), node = null } = {}) {
  const events = EVENTS[provider];
  const data = readSettings(file);
  const hooks = (data.hooks ??= {});
  for (const event of events) {
    if (hooks[event] !== undefined && !Array.isArray(hooks[event])) {
      throw new SettingsError(`hooks.${event} in ${file} isn't an array — nothing was changed.`);
    }
  }

  // The relay lives outside any npx cache, so it keeps working after a clean-up.
  fs.mkdirSync(path.dirname(script), { recursive: true, mode: 0o700 });
  fs.copyFileSync(fileURLToPath(new URL('./hook.mjs', import.meta.url)), script);
  if (!IS_WIN(process.platform)) fs.writeFileSync(launcherFor(script), LAUNCHER, { mode: 0o755 });

  if (fs.existsSync(file) && !fs.existsSync(file + BACKUP_SUFFIX)) fs.copyFileSync(file, file + BACKUP_SUFFIX);

  // Earlier versions' entries make way for ours.
  let migrated = 0;
  for (const event of Object.keys(hooks)) {
    if (!Array.isArray(hooks[event])) continue;
    hooks[event] = hooks[event].flatMap((g) => {
      if (!g || !Array.isArray(g.hooks)) return [g];
      const rest = g.hooks.filter((h) => !isLegacy(h, provider));
      migrated += g.hooks.length - rest.length;
      return rest.length || g.hooks.length === 0 ? [{ ...g, hooks: rest }] : [];
    });
    if (hooks[event].length === 0) delete hooks[event];
  }

  const entry = { type: 'command', command: commandFor(script, undefined, provider, node), timeout: 5, async: true };
  let added = 0;
  let updated = 0;
  for (const event of events) {
    const groups = (hooks[event] ??= []);
    const existing = groups.flatMap((g) => Array.isArray(g?.hooks) ? g.hooks : [])
      .filter((hook) => isOurs(hook, script, provider));
    if (existing.length) {
      if (node && IS_WIN(process.platform)) {
        for (const hook of existing) {
          if (hook.command === entry.command) continue;
          hook.command = entry.command;
          updated++;
        }
      }
      continue;
    }
    groups.push({ matcher: '', hooks: [entry] });
    added++;
  }
  if (added > 0 || migrated > 0 || updated > 0) writeSettings(file, data);
  return { added, migrated, backup: file + BACKUP_SUFFIX };
}

export function uninstallHooks({ provider = 'claude', file = fileFor(provider), script = hookScriptPath() } = {}) {
  if (!fs.existsSync(file)) return { removed: 0 };
  const data = readSettings(file);
  let removed = 0;
  for (const [event, groups] of Object.entries(data.hooks ?? {})) {
    if (!Array.isArray(groups)) continue;
    const kept = [];
    for (const g of groups) {
      if (!g || !Array.isArray(g.hooks)) {
        kept.push(g);
        continue;
      }
      const rest = g.hooks.filter((h) => !isOurs(h, script, provider) && !isLegacy(h, provider));
      removed += g.hooks.length - rest.length;
      if (rest.length > 0) kept.push({ ...g, hooks: rest });
      else if (g.hooks.length === 0) kept.push(g); // an empty group we didn't make
    }
    if (kept.length > 0) data.hooks[event] = kept;
    else if (groups.length > 0) delete data.hooks[event]; // we emptied it
  }
  if (data.hooks && Object.keys(data.hooks).length === 0) delete data.hooks;
  if (removed > 0) writeSettings(file, data);
  return { removed };
}
