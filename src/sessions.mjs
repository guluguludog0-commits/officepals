// Which Claude Code sessions are running right now.
//
// Claude Code keeps one small file per running session in ~/.claude/sessions
// (<pid>.json: the process id, session id, folder, name and busy/idle). The
// office reads it so that sessions already open when it starts walk in at
// once, and sessions whose process has gone (a closed terminal sends no
// SessionEnd) leave within seconds instead of half an hour.
//
// Best effort: the folder is Claude Code's own and may be missing (older
// versions) or change shape. Anything unexpected reads as "unknown", and the
// office then falls back to hook events alone. Only <pid>.json files are read
// (never the .key files next to them), and only the fields below are kept.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const MAX_FILE = 64 * 1024;
const MAX_NAME = 40;

export function registryDir() {
  return process.env.COZY_AGENTS_CLAUDE_SESSIONS || path.join(os.homedir(), '.claude', 'sessions');
}

/** Is a process with this id running? (EPERM: it is, but it isn't ours.) */
export function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

const clip = (s) => {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > MAX_NAME ? one.slice(0, MAX_NAME - 1) + '…' : one;
};

/**
 * The running sessions, or null when the registry can't be read (then nobody
 * should be sent home on its account).
 * @returns {null | Array<{ pid: number, id: string, project: string | null, name: string | null, busy: boolean, startedAt: number | null }>}
 */
export function runningSessions(dir = registryDir(), alive = processAlive) {
  let files;
  try {
    files = fs.readdirSync(dir).filter((f) => /^\d+\.json$/.test(f));
  } catch {
    return null;
  }
  const out = [];
  for (const f of files) {
    let d;
    try {
      const file = path.join(dir, f);
      if (fs.statSync(file).size > MAX_FILE) continue;
      d = JSON.parse(fs.readFileSync(file, 'utf-8'));
    } catch {
      continue; // being written, or not what we expect
    }
    if (!d || !Number.isInteger(d.pid) || typeof d.sessionId !== 'string' || !d.sessionId) continue;
    if (String(d.pid) + '.json' !== f || !alive(d.pid)) continue; // left behind by a crash
    out.push({
      pid: d.pid,
      id: d.sessionId,
      project: typeof d.cwd === 'string' && d.cwd ? path.basename(d.cwd) : null,
      name: typeof d.name === 'string' && d.name.trim() ? clip(d.name) : null,
      busy: d.status === 'busy',
      startedAt: Number.isFinite(d.startedAt) ? d.startedAt : null,
    });
  }
  return out;
}
