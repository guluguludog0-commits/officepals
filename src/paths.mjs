// Where officepals keeps its files: ~/.officepals (override with OFFICEPALS_HOME).
import * as os from 'node:os';
import * as path from 'node:path';

export const DEFAULT_PORT = 4747;

export function homeDir() {
  return process.env.OFFICEPALS_HOME || path.join(os.homedir(), '.officepals');
}
export const serverFile = () => path.join(homeDir(), 'server.json');
export const statsFile = () => path.join(homeDir(), 'stats.json');
/** Where the earlier name, cozy-agents, kept its files (for moving them over). */
export const legacyHomeDir = () => path.join(os.homedir(), '.cozy-agents');
export const hookScriptPath = () => path.join(homeDir(), 'hooks', 'relay.mjs');
/** The Node the office last ran with; the hook launcher runs the relay with it. */
export const nodePathFile = () => path.join(homeDir(), 'node-path');
/** Codex keeps its user hooks in $CODEX_HOME/hooks.json (~/.codex by default). */
export const codexHome = () => process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
export const codexHooksPath = () => process.env.OFFICEPALS_CODEX_HOOKS || path.join(codexHome(), 'hooks.json');
export const codexIndexPath = () => process.env.OFFICEPALS_CODEX_INDEX || path.join(codexHome(), 'session_index.jsonl');
export const claudeSettingsPath = () =>
  process.env.OFFICEPALS_CLAUDE_SETTINGS || path.join(os.homedir(), '.claude', 'settings.json');
