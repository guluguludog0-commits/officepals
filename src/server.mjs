// The local officepals server: hook events in, live office state out.
//
//   POST /hooks    events from the hook relay (token-checked)
//   GET  /events   Server-Sent Events: a snapshot, then every update
//   GET  /stats/week  this week's numbers (the week page)
//   GET  /*        the office web page (web/)
//
// Listens on 127.0.0.1 only and refuses requests whose Host isn't loopback,
// so neither the network nor a DNS-rebinding web page can reach it.
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as path from 'node:path';

import { codexIndexPath, serverFile, statsFile } from './paths.mjs';
import { hookSetup } from './install.mjs';
import { runningSessions, registryDir } from './sessions.mjs';
import { adopt, apply, createState, prune, setTitle } from './state.mjs';
import { createStats, dayKey, loadStats, record, saveStats, today, week } from './stats.mjs';
import { readCodexTitle, readTitle } from './title.mjs';

const MAX_BODY = 16 * 1024;
const PRUNE_EVERY_MS = 60_000;
const HEARTBEAT_MS = 15_000;
/** Re-read a session's title at most this often, plus at the moments it changes. */
const TITLE_EVERY_MS = 20_000;
const TITLE_EVENTS = new Set(['SessionStart', 'UserPromptSubmit', 'Stop']);
/** How often to check which sessions are running. A tracked session leaves
 *  after missing from two checks in a row (a file mid-write reads as missing). */
const RUNNING_EVERY_MS = 4_000;
const MISSES_TO_LEAVE = 2;
/** A session that just said goodbye isn't let back in while its process exits. */
const ENDED_GRACE_MS = 60_000;
/** A rename lands in a file; react this soon after it changes (debounced). */
const WATCH_DEBOUNCE_MS = 120;
/** Stats are written this long after the last change (and on close). */
const SAVE_STATS_AFTER_MS = 2_000;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.png': 'image/png',
};

function loopbackHost(hostHeader, port) {
  const allowed = [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`];
  return allowed.includes(String(hostHeader).toLowerCase());
}

export async function startServer({ port, webDir, log = () => {}, writeServerFile = true, sessionsDir = registryDir(), stats: statsPath = statsFile(), codexIndex = codexIndexPath() }) {
  const token = crypto.randomBytes(24).toString('hex');
  const state = createState();
  let lastEventAt = null;
  // Daily stats: loaded from disk, saved shortly after each change.
  const stats = statsPath ? loadStats(statsPath) : createStats();
  let statsDay = dayKey(Date.now());
  let saveTimer = null;
  const saveNow = () => {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!statsPath) return;
    try {
      saveStats(statsPath, stats);
    } catch (err) {
      log(`couldn't save stats: ${err.message}`);
    }
  };
  const statsUpdate = () => ({ type: 'stats', today: today(stats, Date.now()) });
  const clients = new Set();
  const titleReadAt = new Map(); // session id -> last read
  const misses = new Map();      // tracked session id -> checks it was missing from
  const registryName = new Map(); // session id -> the name Claude Code lists it under
  const endedAt = new Map();     // session id -> when SessionEnd arrived

  /** Let in sessions that are running but not here yet; see off those whose
   *  process has stopped. Announces a fresh snapshot when anything changed. */
  function syncRunning() {
    const running = sessionsDir ? runningSessions(sessionsDir) : null;
    if (!running) return; // unknown: change nothing
    const now = Date.now();
    for (const [id, t] of endedAt) if (now - t > ENDED_GRACE_MS) endedAt.delete(id);
    let changed = false;
    const ids = new Set();
    for (const r of running) {
      if (endedAt.has(r.id)) continue;
      ids.add(r.id);
      misses.delete(r.id);
      if (adopt(state, r, now)) {
        changed = true;
        log(`found running session · ${r.project ?? r.id.slice(0, 8)}`);
      }
      // Renamed in Claude Code: the list has the new name at once.
      if (r.name && registryName.get(r.id) !== r.name) {
        registryName.set(r.id, r.name);
        if (setTitle(state, r.id, r.name) && !changed) announceTitle(r.id);
      }
    }
    for (const [id, s] of Object.entries(state.sessions)) {
      if (!s.tracked || ids.has(id)) continue;
      const n = (misses.get(id) ?? 0) + 1;
      if (n < MISSES_TO_LEAVE) {
        misses.set(id, n);
        continue;
      }
      misses.delete(id);
      titleReadAt.delete(id);
      registryName.delete(id);
      const facts = [];
      apply(state, { session: id, event: 'SessionEnd' }, now, facts);
      recordFacts(facts, now);
      changed = true;
      log(`session gone · ${s.project ?? id.slice(0, 8)}`);
    }
    if (changed) broadcast(snapshot());
  }

  /** Read the session's title from its log now and then, and announce changes. */
  async function refreshTitle(ev) {
    const s = state.sessions[ev.session];
    const codex = ev.provider === 'codex';
    if (!s || (!codex && !ev.transcript)) return;
    if (registryName.has(ev.session)) return; // Claude Code's own list has the current name
    const last = titleReadAt.get(ev.session) ?? 0;
    if (s.title && !TITLE_EVENTS.has(ev.event) && Date.now() - last < TITLE_EVERY_MS) return;
    titleReadAt.set(ev.session, Date.now());
    const title = codex ? await readCodexTitle(ev.session) : await readTitle(ev.transcript);
    if (title && setTitle(state, ev.session, title)) {
      broadcast({ type: 'update', ts: Date.now(), event: { session: ev.session, event: 'TitleChanged' }, session: state.sessions[ev.session] });
    }
  }

  const announceTitle = (id) =>
    broadcast({ type: 'update', ts: Date.now(), event: { session: id, event: 'TitleChanged' }, session: state.sessions[id] });

  /** Codex's session index changed (a rename, a new title): re-read its sessions' titles. */
  async function refreshCodexTitles() {
    for (const [id, s] of Object.entries(state.sessions)) {
      if (s.provider !== 'codex') continue;
      const title = await readCodexTitle(id, codexIndex);
      if (title && setTitle(state, id, title)) announceTitle(id);
    }
  }

  /** Watch a folder for changes (to one file, if named), debounced; null if it can't be watched. */
  function watch(dir, file, onChange) {
    let timer = null;
    try {
      const w = fs.watch(dir, (_, name) => {
        if (file && name && name !== file) return;
        clearTimeout(timer);
        timer = setTimeout(onChange, WATCH_DEBOUNCE_MS);
      });
      w.on('error', () => w.close());
      return { close: () => { clearTimeout(timer); w.close(); } };
    } catch {
      return null; // missing folder: the timers still catch changes, just later
    }
  }

  const send = (res, msg) => res.write(`data: ${JSON.stringify(msg)}\n\n`);
  const broadcast = (msg) => clients.forEach((res) => send(res, msg));
  const snapshot = () => ({ type: 'snapshot', now: Date.now(), sessions: state.sessions, stats: today(stats, Date.now()) });

  function serveStatic(req, res) {
    const url = new URL(req.url, 'http://x');
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = path.resolve(webDir, rel);
    if (!file.startsWith(path.resolve(webDir) + path.sep)) return void res.writeHead(404).end();
    fs.readFile(file, (err, data) => {
      if (err) return void res.writeHead(404).end('not found');
      res.writeHead(200, {
        'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      res.end(data);
    });
  }

  function recordFacts(facts, ts) {
    if (!facts.length) return;
    for (const fact of facts) record(stats, fact, ts);
    broadcast(statsUpdate());
    if (statsPath && !saveTimer) saveTimer = setTimeout(saveNow, SAVE_STATS_AFTER_MS);
  }

  function receiveHook(req, res) {
    if (req.headers['x-officepals-token'] !== token) return void res.writeHead(401).end();
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > MAX_BODY) req.destroy();
    });
    req.on('end', () => {
      res.writeHead(204).end();
      let ev;
      try {
        ev = JSON.parse(body);
      } catch {
        return;
      }
      if (!ev || typeof ev.session !== 'string' || !ev.session || typeof ev.event !== 'string' || !ev.event) return;
      const ts = Date.now();
      lastEventAt = ts;
      const facts = [];
      apply(state, ev, ts, facts);
      broadcast({ type: 'update', ts, event: ev, session: state.sessions[ev.session] ?? null });
      recordFacts(facts, ts);
      log(`${ev.event}${ev.tool ? ' ' + ev.tool : ''} · ${ev.project ?? ev.session.slice(0, 8)}`);
      if (ev.event === 'SessionEnd') {
        titleReadAt.delete(ev.session);
        misses.delete(ev.session);
        endedAt.set(ev.session, ts);
      } else {
        endedAt.delete(ev.session); // back again (a resumed session)
        refreshTitle(ev);
      }
    });
  }

  function streamEvents(req, res) {
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      connection: 'keep-alive',
    });
    send(res, snapshot());
    clients.add(res);
    req.on('close', () => clients.delete(res));
  }

  const server = http.createServer((req, res) => {
    if (!loopbackHost(req.headers.host, actualPort)) return void res.writeHead(403).end();
    if (req.method === 'POST' && req.url === '/hooks') return receiveHook(req, res);
    if (req.method === 'GET' && req.url === '/events') return streamEvents(req, res);
    if (req.method === 'GET' && req.url === '/diagnostics') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return void res.end(JSON.stringify({ claude: hookSetup('claude'), codex: hookSetup('codex'), lastEventAt }));
    }
    if (req.method === 'GET' && req.url.split('?')[0] === '/stats/week') {
      // ?until=<ms>: the week ending on that day (the weekly report asks for last week)
      const until = Number(new URL(req.url, 'http://x').searchParams.get('until'));
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      return void res.end(JSON.stringify(week(stats, Number.isFinite(until) && until > 0 ? Math.min(until, Date.now()) : Date.now())));
    }
    if (req.method === 'GET') return serveStatic(req, res);
    res.writeHead(405).end();
  });

  let actualPort = port;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      actualPort = server.address().port;
      resolve();
    });
  });

  if (writeServerFile) {
    fs.mkdirSync(path.dirname(serverFile()), { recursive: true, mode: 0o700 });
    fs.writeFileSync(serverFile(), JSON.stringify({ port: actualPort, token, pid: process.pid }), { mode: 0o600 });
  }

  syncRunning();
  // Renames show up at once: watch the files the names live in.
  const watchers = [
    sessionsDir && watch(sessionsDir, null, syncRunning),
    codexIndex && watch(path.dirname(codexIndex), path.basename(codexIndex), refreshCodexTitles),
  ].filter(Boolean);
  const timers = [
    setInterval(syncRunning, RUNNING_EVERY_MS),
    setInterval(() => {
      const before = Object.keys(state.sessions).length;
      prune(state, Date.now());
      if (Object.keys(state.sessions).length !== before) broadcast(snapshot());
      // Past midnight: a new day's (empty) numbers.
      if (dayKey(Date.now()) !== statsDay) {
        statsDay = dayKey(Date.now());
        broadcast(statsUpdate());
      }
    }, PRUNE_EVERY_MS),
    setInterval(() => clients.forEach((res) => res.write(': ping\n\n')), HEARTBEAT_MS),
  ];

  return {
    port: actualPort,
    token,
    state,
    syncRunning, // checks now (tests; it also runs on a timer)
    refreshCodexTitles,
    stats,
    close() {
      timers.forEach(clearInterval);
      watchers.forEach((w) => w.close());
      if (saveTimer) saveNow();
      clients.forEach((res) => res.end());
      if (writeServerFile) {
        try {
          const s = JSON.parse(fs.readFileSync(serverFile(), 'utf-8'));
          if (s.pid === process.pid) fs.unlinkSync(serverFile());
        } catch {
          /* already gone */
        }
      }
      return new Promise((resolve) => server.close(resolve));
    },
  };
}
