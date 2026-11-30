import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { startServer } from '../src/server.mjs';
import { apply, createState } from '../src/state.mjs';
import { KEEP_DAYS, createStats, dayKey, loadStats, record, saveStats, today } from '../src/stats.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cozy-stats-'));
const NOON = new Date(2026, 10, 30, 12).getTime();

describe('daily stats', () => {
  it('adds up waits (count, total, longest) and finished turns per local day', () => {
    const st = createStats();
    record(st, { type: 'wait', ms: 30_000 }, NOON);
    record(st, { type: 'wait', ms: 90_000 }, NOON + 1000);
    record(st, { type: 'turn', ms: 300_000 }, NOON + 2000);
    assert.deepEqual(today(st, NOON), { day: '2026-11-30', waits: 2, waitMs: 120_000, longestWaitMs: 90_000, turns: 1, workMs: 300_000 });
    assert.equal(today(st, NOON + 24 * 3600_000).waits, 0, 'a new day starts at zero');
    assert.equal(record(st, { type: 'nonsense' }, NOON), false);
  });

  it(`keeps the last ${KEEP_DAYS} days`, () => {
    const st = createStats();
    for (let i = 0; i < KEEP_DAYS + 5; i++) record(st, { type: 'turn', ms: 1 }, NOON + i * 24 * 3600_000);
    assert.equal(Object.keys(st.days).length, KEEP_DAYS);
    assert.ok(!(dayKey(NOON) in st.days));
  });

  it('saves and loads, and ignores a broken file', () => {
    const file = path.join(tmp(), 'stats.json');
    const st = createStats();
    record(st, { type: 'wait', ms: 5000 }, NOON);
    saveStats(file, st);
    assert.deepEqual(loadStats(file).days, st.days);
    fs.writeFileSync(file, '{ not json');
    assert.deepEqual(loadStats(file).days, {});
    fs.writeFileSync(file, JSON.stringify({ days: { 'bad-key': {}, '2026-11-30': { waits: -3, turns: 'x', waitMs: 10 } } }));
    assert.deepEqual(loadStats(file).days, { '2026-11-30': { waits: 0, waitMs: 10, longestWaitMs: 0, turns: 0, workMs: 0 } });
  });

  it('gets its facts from the session state', () => {
    const out = [];
    const st = createState();
    apply(st, { session: 's', event: 'UserPromptSubmit' }, 0, out);
    apply(st, { session: 's', event: 'PermissionRequest', tool: 'Bash' }, 1000, out);
    apply(st, { session: 's', event: 'PostToolUse', tool: 'Bash' }, 21_000, out);
    apply(st, { session: 's', event: 'Stop' }, 60_000, out);
    assert.deepEqual(out, [{ type: 'wait', ms: 20_000 }, { type: 'turn', ms: 60_000 }]);
  });

  it('survives a server restart', async () => {
    const file = path.join(tmp(), 'stats.json');
    const webDir = fileURLToPath(new URL('../web/', import.meta.url));
    const opts = { port: 0, webDir, writeServerFile: false, sessionsDir: false, stats: file };
    const post = (srv, body) => fetch(`http://127.0.0.1:${srv.port}/hooks`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-officepals-token': srv.token }, body: JSON.stringify(body),
    });
    const a = await startServer(opts);
    await post(a, { session: 's', event: 'PermissionRequest', tool: 'Bash' });
    await new Promise((r) => setTimeout(r, 30));
    await post(a, { session: 's', event: 'PostToolUse', tool: 'Bash' });
    await new Promise((r) => setTimeout(r, 30));
    await a.close(); // saves what's pending
    const b = await startServer(opts);
    try {
      assert.equal(today(b.stats, Date.now()).waits, 1);
    } finally {
      await b.close();
    }
  });
});
