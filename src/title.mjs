// The title Claude Code shows for a session, read from its transcript (JSONL).
//
// Claude Code appends title records as a conversation goes on:
//   {"type":"custom-title","customTitle":"…"}  — the user's /rename, which wins
//   {"type":"ai-title","aiTitle":"…"}          — the one it generates
// The newest is near the end, so only the file's tail is read (then its head,
// for a session whose tail is one long tool result). Prompts are never read.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { codexIndexPath } from './paths.mjs';

const SCAN_BYTES = 128 * 1024;
const MAX_TITLE = 40;

/** Only transcripts under ~/.claude/projects are read (override for tests).
 *  Windows paths compare without regard to case or slash direction. */
export function transcriptAllowed(file, root = process.env.OFFICEPALS_TRANSCRIPTS || path.join(os.homedir(), '.claude', 'projects'), p = path) {
  if (typeof file !== 'string' || !file.toLowerCase().endsWith('.jsonl')) return false;
  const fold = p.sep === '\\' ? (s) => s.toLowerCase() : (s) => s;
  return fold(p.resolve(file)).startsWith(fold(p.resolve(root) + p.sep));
}

function titlesIn(chunk) {
  const found = {};
  for (const line of chunk.split('\n')) {
    if (!line.includes('itle"')) continue;
    let rec;
    try {
      rec = JSON.parse(line);
    } catch {
      continue; // a line cut by the read window
    }
    if (rec?.type === 'custom-title' && typeof rec.customTitle === 'string' && rec.customTitle.trim()) found.custom = rec.customTitle;
    if (rec?.type === 'ai-title' && typeof rec.aiTitle === 'string' && rec.aiTitle.trim()) found.ai = rec.aiTitle;
  }
  return found;
}

async function readRange(fh, start, end) {
  const length = Math.max(0, end - start);
  const buf = Buffer.alloc(length);
  await fh.read(buf, 0, length, start);
  return buf.toString('utf-8');
}

/** One line, at most MAX_TITLE characters; null when empty. */
function clipTitle(raw) {
  const title = String(raw).replace(/\s+/g, ' ').trim();
  if (!title) return null;
  return title.length > MAX_TITLE ? title.slice(0, MAX_TITLE - 1) + '…' : title;
}

/** The session's title, or null. Never throws. */
export async function readTitle(file) {
  if (!transcriptAllowed(file)) return null;
  let fh;
  try {
    fh = await fs.promises.open(file, 'r');
    const { size } = await fh.stat();
    const late = titlesIn(await readRange(fh, Math.max(0, size - SCAN_BYTES), size));
    const early = !late.custom && size > SCAN_BYTES ? titlesIn(await readRange(fh, 0, SCAN_BYTES)) : {};
    return clipTitle(late.custom ?? early.custom ?? late.ai ?? early.ai ?? '');
  } catch {
    return null;
  } finally {
    await fh?.close();
  }
}

/**
 * A Codex session's title: the newest "thread_name" for its id in Codex's
 * session index (~/.codex/session_index.jsonl), read from the end. Null when
 * there's none.
 */
export async function readCodexTitle(sessionId, file = codexIndexPath()) {
  if (typeof sessionId !== 'string' || !sessionId) return null;
  let fh;
  try {
    fh = await fs.promises.open(file, 'r');
    const { size } = await fh.stat();
    const chunk = await readRange(fh, Math.max(0, size - SCAN_BYTES), size);
    let title = null;
    for (const line of chunk.split('\n')) {
      if (!line.includes(sessionId)) continue;
      try {
        const rec = JSON.parse(line);
        if (rec?.id === sessionId && typeof rec.thread_name === 'string' && rec.thread_name.trim()) title = rec.thread_name;
      } catch {
        // a line cut by the read window
      }
    }
    return title ? clipTitle(title) : null;
  } catch {
    return null;
  } finally {
    await fh?.close();
  }
}
