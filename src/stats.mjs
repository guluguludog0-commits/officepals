// Daily stats, kept on disk (~/.cozy-agents/stats.json) so they survive a
// reload and a restart: how often and how long your agents waited on you, and
// how many turns they finished. Counts only; nothing about what was done.
import * as fs from 'node:fs';
import * as path from 'node:path';

/** Days kept on disk. */
export const KEEP_DAYS = 60;

const pad = (n) => String(n).padStart(2, '0');

/** The local calendar day of a time, "2026-11-30". */
export function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const emptyDay = () => ({ waits: 0, waitMs: 0, longestWaitMs: 0, turns: 0, workMs: 0 });

export function createStats(days = {}) {
  return { days };
}

/** Add a fact from the session state: a wait that ended, or a turn that did. */
export function record(stats, fact, ts) {
  const key = dayKey(ts);
  const d = (stats.days[key] ??= emptyDay());
  const ms = Math.max(0, Math.round(Number(fact.ms) || 0));
  if (fact.type === 'wait') {
    d.waits++;
    d.waitMs += ms;
    d.longestWaitMs = Math.max(d.longestWaitMs, ms);
  } else if (fact.type === 'turn') {
    d.turns++;
    d.workMs += ms;
  } else {
    return false;
  }
  const keys = Object.keys(stats.days).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete stats.days[old];
  return true;
}

/** Today's numbers (zeros on a fresh day), with the day they're for. */
export function today(stats, ts) {
  const key = dayKey(ts);
  return { day: key, ...(stats.days[key] ?? emptyDay()) };
}

/** Read the stats file; anything missing or odd starts afresh. */
export function loadStats(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf-8'));
    const days = {};
    for (const [key, d] of Object.entries(data?.days ?? {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !d || typeof d !== 'object') continue;
      const day = emptyDay();
      for (const k of Object.keys(day)) if (Number.isFinite(d[k]) && d[k] >= 0) day[k] = d[k];
      days[key] = day;
    }
    return createStats(days);
  } catch {
    return createStats();
  }
}

export function saveStats(file, stats) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, days: stats.days }, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, file);
}
