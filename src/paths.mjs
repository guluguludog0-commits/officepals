// Where cozy-agents keeps its files: ~/.cozy-agents (override with COZY_AGENTS_HOME).
import * as os from 'node:os';
import * as path from 'node:path';

export const DEFAULT_PORT = 4747;

export function homeDir() {
  return process.env.COZY_AGENTS_HOME || path.join(os.homedir(), '.cozy-agents');
}
export const serverFile = () => path.join(homeDir(), 'server.json');
export const statsFile = () => path.join(homeDir(), 'stats.json');
export const hookScriptPath = () => path.join(homeDir(), 'hooks', 'claude-hook.mjs');
export const claudeSettingsPath = () =>
  process.env.COZY_AGENTS_CLAUDE_SETTINGS || path.join(os.homedir(), '.claude', 'settings.json');
