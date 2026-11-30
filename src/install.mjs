// Install / uninstall cozy-agents' hook entries in ~/.claude/settings.json.
//
// - Never rewrites what it doesn't own: other hooks and settings are kept
//   as they are, and an unreadable or oddly shaped file aborts the change.
// - A one-time backup (settings.json.cozy-agents.backup) is made before the
//   first change.
// - Our entries run the relay script asynchronously, so Claude Code never
//   waits on the office.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import { claudeSettingsPath, hookScriptPath } from './paths.mjs';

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
export const BACKUP_SUFFIX = '.cozy-agents.backup';
const DEFAULT_SCRIPT = /[\\/]\.cozy-agents[\\/]hooks[\\/]claude-hook\.mjs"?$/;
/** The hook command. Forward slashes on Windows too: Node takes them, and
 *  Claude Code may run hooks through Git Bash, where a backslash escapes. */
export const commandFor = (script, platform = process.platform) =>
  `node "${platform === 'win32' ? script.replace(/\\/g, '/') : script}"`;

/** One of our entries: the command we write for this install's relay, or a
 *  relay in the default ~/.cozy-agents location (installs made before a
 *  custom home was set). */
const isOurs = (h, script) =>
  h && typeof h.command === 'string' && (h.command.trim() === commandFor(script) || DEFAULT_SCRIPT.test(h.command.trim()));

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
  const tmp = `${file}.cozy-agents.tmp`;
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

export function areHooksInstalled(file = claudeSettingsPath(), script = hookScriptPath()) {
  let data;
  try {
    data = readSettings(file);
  } catch {
    return false;
  }
  return Object.values(data.hooks ?? {}).some(
    (groups) => Array.isArray(groups) && groups.some((g) => g?.hooks?.some?.((h) => isOurs(h, script))),
  );
}

export function installHooks({ file = claudeSettingsPath(), script = hookScriptPath() } = {}) {
  const data = readSettings(file);
  const hooks = (data.hooks ??= {});
  for (const event of HOOK_EVENTS) {
    if (hooks[event] !== undefined && !Array.isArray(hooks[event])) {
      throw new SettingsError(`hooks.${event} in ${file} isn't an array — nothing was changed.`);
    }
  }

  // The relay lives outside any npx cache, so it keeps working after a clean-up.
  fs.mkdirSync(path.dirname(script), { recursive: true, mode: 0o700 });
  fs.copyFileSync(fileURLToPath(new URL('./hook.mjs', import.meta.url)), script);

  if (fs.existsSync(file) && !fs.existsSync(file + BACKUP_SUFFIX)) fs.copyFileSync(file, file + BACKUP_SUFFIX);

  const entry = { type: 'command', command: commandFor(script), timeout: 5, async: true };
  let added = 0;
  for (const event of HOOK_EVENTS) {
    const groups = (hooks[event] ??= []);
    if (groups.some((g) => g?.hooks?.some?.((h) => isOurs(h, script)))) continue;
    groups.push({ matcher: '', hooks: [entry] });
    added++;
  }
  if (added > 0) writeSettings(file, data);
  return { added, backup: file + BACKUP_SUFFIX };
}

export function uninstallHooks({ file = claudeSettingsPath(), script = hookScriptPath() } = {}) {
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
      const rest = g.hooks.filter((h) => !isOurs(h, script));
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
