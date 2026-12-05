// Daily stats, kept on disk (~/.officepals/stats.json) so they survive a
// reload and a restart: how often and how long your agents waited on you (by
// the hour the wait began, and by project folder), and how many turns they
// finished. Counts and folder names only; nothing about what was done.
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

const emptyDay = () => ({ waits: 0, waitMs: 0, unknownWaits: 0, closedWaits: 0, closedWaitMs: 0, longestWaitMs: 0, turns: 0, workMs: 0 });
/** The day's extras: waiting by hour (24 × ms) and by project (name -> { waits, waitMs }). */
const emptyExtra = () => ({ hours: Array(24).fill(0), projects: {} });
/** Projects kept per day (the rest go under "…"). */
export const MAX_PROJECTS = 12;
const OTHER = '…';

export function createStats(days = {}, extra = {}) {
  return { days, extra };
}

/** Add a fact from the session state: a wait that ended, or a turn that did. */
export function record(stats, fact, ts) {
  const key = dayKey(ts);
  if (fact.type !== 'wait' && fact.type !== 'turn') return false;
  const d = (stats.days[key] ??= emptyDay());
  const ms = Math.max(0, Math.round(Number(fact.ms) || 0));
  if (fact.type === 'wait') {
    d.waits++;
    if (fact.closed) {
      d.closedWaits++;
      d.closedWaitMs += ms;
    } else if (fact.ms === null) {
      d.unknownWaits++;
    } else {
      d.waitMs += ms;
      d.longestWaitMs = Math.max(d.longestWaitMs, ms);
    }
    // when it began (its own hour, even if it ran on past it) and whose it was
    const x = (stats.extra[key] ??= emptyExtra());
    const timedMs = fact.closed ? 0 : ms;
    x.hours[new Date(fact.since ?? ts - ms).getHours()] += timedMs;
    let name = typeof fact.project === 'string' && fact.project ? fact.project.slice(0, 60) : OTHER;
    if (!(name in x.projects) && Object.keys(x.projects).filter((k) => k !== OTHER).length >= MAX_PROJECTS) name = OTHER; // ("…" not counted)
    const p = (x.projects[name] ??= { waits: 0, waitMs: 0 });
    p.waits++;
    p.waitMs += timedMs;
  } else {
    d.turns++;
    d.workMs += ms;
  }
  const keys = Object.keys(stats.days).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) { delete stats.days[old]; delete stats.extra[old]; }
  return true;
}

/** Today's numbers (zeros on a fresh day), with the day they're for. */
export function today(stats, ts) {
  const key = dayKey(ts);
  return { day: key, ...(stats.days[key] ?? emptyDay()) };
}

/**
 * The week up to the day of `ts`: the seven days in order (empty ones too), what
 * the week adds up to, waiting by hour of day and by project, and the week before's
 * totals to compare with.
 */
export function week(stats, ts) {
  const dayAt = (i) => { const d = new Date(ts); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i); return dayKey(d.getTime()); };
  const sum = (keys) => {
    const t = { ...emptyDay(), hours: Array(24).fill(0), projects: {} };
    for (const k of keys) {
      const d = stats.days[k];
      if (d) {
        t.waits += d.waits;
        t.waitMs += d.waitMs;
        t.unknownWaits += d.unknownWaits ?? 0;
        t.closedWaits += d.closedWaits ?? 0;
        t.closedWaitMs += d.closedWaitMs ?? 0;
        t.turns += d.turns;
        t.workMs += d.workMs;
        t.longestWaitMs = Math.max(t.longestWaitMs, d.longestWaitMs);
      }
      const x = stats.extra[k];
      if (!x) continue;
      x.hours.forEach((ms, h) => (t.hours[h] += ms));
      for (const [name, p] of Object.entries(x.projects)) {
        const q = (t.projects[name] ??= { waits: 0, waitMs: 0 });
        q.waits += p.waits; q.waitMs += p.waitMs;
      }
    }
    return t;
  };
  const keys = [6, 5, 4, 3, 2, 1, 0].map(dayAt);
  const { hours, projects, ...totals } = sum(keys);
  const { hours: _h, projects: _p, ...before } = sum([13, 12, 11, 10, 9, 8, 7].map(dayAt));
  return {
    days: keys.map((day) => ({ day, ...(stats.days[day] ?? emptyDay()) })),
    totals,
    hours,
    projects: Object.entries(projects).map(([name, p]) => ({ name, ...p })).sort((a, b) => b.waitMs - a.waitMs),
    before,
  };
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
    const extra = {};
    for (const [key, x] of Object.entries(data?.extra ?? {})) {
      if (!(key in days) || !x || typeof x !== 'object') continue;
      const e = emptyExtra();
      if (Array.isArray(x.hours)) x.hours.slice(0, 24).forEach((ms, h) => (e.hours[h] = Number.isFinite(ms) && ms >= 0 ? ms : 0));
      for (const [name, p] of Object.entries(x.projects ?? {}).slice(0, MAX_PROJECTS + 1)) {
        if (p && Number.isFinite(p.waits) && Number.isFinite(p.waitMs) && p.waits >= 0 && p.waitMs >= 0) e.projects[String(name).slice(0, 60)] = { waits: p.waits, waitMs: p.waitMs };
      }
      extra[key] = e;
    }
    return createStats(days, extra);
  } catch {
    return createStats();
  }
}

export function saveStats(file, stats) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ version: 3, days: stats.days, extra: stats.extra }, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, file);
}
