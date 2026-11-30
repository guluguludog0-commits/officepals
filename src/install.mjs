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
// The relay in the default ~/.officepals location; Codex runs it with "codex".
const DEFAULT_SCRIPT = {
  claude: /[\\/]\.officepals[\\/]hooks[\\/]relay\.mjs"?$/,
  codex: /[\\/]\.officepals[\\/]hooks[\\/]relay\.mjs"? codex$/,
};
// Entries written under the earlier name, cozy-agents: replaced on install,
// removed on uninstall. (Its relay talks to a server that no longer exists.)
const LEGACY_SCRIPT = {
  claude: /[\\/]\.cozy-agents[\\/]hooks[\\/]claude-hook\.mjs"?$/,
  codex: /[\\/]\.cozy-agents[\\/]hooks[\\/]claude-hook\.mjs"? codex$/,
};
const isLegacy = (h, provider = 'claude') => h && typeof h.command === 'string' && LEGACY_SCRIPT[provider].test(h.command.trim());
/** The hook command. Forward slashes on Windows too: Node takes them, and
 *  Claude Code may run hooks through Git Bash, where a backslash escapes. */
export const commandFor = (script, platform = process.platform, provider = 'claude') =>
  `node "${platform === 'win32' ? script.replace(/\\/g, '/') : script}"${provider === 'codex' ? ' codex' : ''}`;

/** One of our entries: the command we write for this install's relay, or a
 *  relay in the default ~/.officepals location (installs made before a
 *  custom home was set). */
const isOurs = (h, script, provider = 'claude') =>
  h && typeof h.command === 'string' &&
  (h.command.trim() === commandFor(script, undefined, provider) || DEFAULT_SCRIPT[provider].test(h.command.trim()));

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

/** Hooks left by cozy-agents (this project's earlier name). */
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

export function installHooks({ provider = 'claude', file = fileFor(provider), script = hookScriptPath() } = {}) {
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

  if (fs.existsSync(file) && !fs.existsSync(file + BACKUP_SUFFIX)) fs.copyFileSync(file, file + BACKUP_SUFFIX);

  // cozy-agents' entries make way for ours.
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

  const entry = { type: 'command', command: commandFor(script, undefined, provider), timeout: 5, async: true };
  let added = 0;
  for (const event of events) {
    const groups = (hooks[event] ??= []);
    if (groups.some((g) => g?.hooks?.some?.((h) => isOurs(h, script, provider)))) continue;
    groups.push({ matcher: '', hooks: [entry] });
    added++;
  }
  if (added > 0 || migrated > 0) writeSettings(file, data);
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
