import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { toEvent } from '../src/hook.mjs';
import { startServer } from '../src/server.mjs';
import { apply, createState } from '../src/state.mjs';
import { KEEP_DAYS, MAX_PROJECTS, createStats, dayKey, loadStats, record, saveStats, today, week } from '../src/stats.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cozy-stats-'));
const NOON = new Date(2026, 10, 30, 12).getTime();

describe('daily stats', () => {
  it('adds up waits (count, total, longest) and finished turns per local day', () => {
    const st = createStats();
    record(st, { type: 'wait', ms: 30_000 }, NOON);
    record(st, { type: 'wait', ms: 90_000 }, NOON + 1000);
    record(st, { type: 'turn', ms: 300_000 }, NOON + 2000);
    assert.deepEqual(today(st, NOON), { day: '2026-11-30', closedWaits: 0, closedWaitMs: 0, unknownWaits: 0, waits: 2, waitMs: 120_000, longestWaitMs: 90_000, turns: 1, workMs: 300_000 });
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
    assert.deepEqual(loadStats(file).extra, st.extra);
    fs.writeFileSync(file, '{ not json');
    assert.deepEqual(loadStats(file).days, {});
    fs.writeFileSync(file, JSON.stringify({ days: { 'bad-key': {}, '2026-11-30': { waits: -3, turns: 'x', waitMs: 10 } } }));
    assert.deepEqual(loadStats(file).days, { '2026-11-30': { closedWaits: 0, closedWaitMs: 0, unknownWaits: 0, waits: 0, waitMs: 10, longestWaitMs: 0, turns: 0, workMs: 0 } });
  });

  it('keeps waiting by the hour it began and by project', () => {
    const st = createStats();
    const at10 = new Date(2026, 10, 30, 10, 59).getTime();
    record(st, { type: 'wait', ms: 120_000, project: 'shop' }, at10 + 120_000); // began 10:59, ended 11:01
    record(st, { type: 'wait', ms: 30_000, project: 'shop' }, NOON);
    record(st, { type: 'wait', ms: 10_000 }, NOON);
    const x = st.extra['2026-11-30'];
    assert.equal(x.hours[10], 120_000);
    assert.equal(x.hours[11], 30_000 + 10_000);
    assert.deepEqual(x.projects.shop, { waits: 2, waitMs: 150_000 });
    assert.deepEqual(x.projects['…'], { waits: 1, waitMs: 10_000 });
    for (let i = 0; i < MAX_PROJECTS + 3; i++) record(st, { type: 'wait', ms: 1, project: `p${i}` }, NOON);
    assert.equal(Object.keys(x.projects).length, MAX_PROJECTS + 1, 'past the limit, the rest share "…"');
  });

  it('adds up the week (seven days, the week before to compare)', () => {
    const st = createStats();
    const DAY = 24 * 3600_000;
    record(st, { type: 'wait', ms: 60_000, project: 'a' }, NOON);
    record(st, { type: 'wait', ms: 30_000, project: 'b' }, NOON - 3 * DAY);
    record(st, { type: 'turn', ms: 600_000 }, NOON - 6 * DAY);
    record(st, { type: 'wait', ms: 90_000, project: 'a' }, NOON - 7 * DAY);  // the week before
    const w = week(st, NOON);
    assert.equal(w.days.length, 7);
    assert.equal(w.days[6].day, '2026-11-30');
    assert.equal(w.days[0].day, dayKey(NOON - 6 * DAY));
    assert.deepEqual([w.totals.waits, w.totals.waitMs, w.totals.turns], [2, 90_000, 1]);
    assert.deepEqual(w.projects.map((p) => p.name), ['a', 'b']);
    assert.equal(w.hours.reduce((a, b) => a + b, 0), 90_000);
    assert.deepEqual([w.before.waits, w.before.waitMs], [1, 90_000]);
  });

  it('gets its facts from the session state', () => {
    const out = [];
    const st = createState();
    apply(st, { session: 's', event: 'UserPromptSubmit' }, 0, out);
    apply(st, { session: 's', event: 'PermissionRequest', tool: 'Bash' }, 1000, out);
    apply(st, { session: 's', event: 'PostToolUse', tool: 'Bash' }, 21_000, out);
    apply(st, { session: 's', event: 'Stop' }, 60_000, out);
    assert.deepEqual(out, [{ type: 'wait', ms: null, since: 1000, closed: false, project: null }, { type: 'turn', ms: 60_000 }]);
  });

  it('subtracts execution from approval waits and keeps the original start hour', () => {
    for (const result of ['PostToolUse', 'PostToolUseFailure']) {
      const st = createState(), stats = createStats(), facts = [];
      const raw = { session_id: 's', tool_name: 'Bash', tool_use_id: 'a', cwd: '/shop' };
      apply(st, toEvent({ ...raw, hook_event_name: 'PermissionRequest' }), NOON - 1000, facts);
      const finish = { ...raw, hook_event_name: result, duration_ms: 60_000 };
      apply(st, toEvent({ ...finish, tool_use_id: 'other' }), NOON, facts);
      assert.equal(facts.length, 0);
      apply(st, toEvent(finish), NOON + 64_000, facts);
      for (const f of facts) record(stats, f, NOON + 64_000);
      const w = week(stats, NOON);
      assert.equal(w.totals.waitMs, 5000);
      assert.equal(w.hours[11], 5000);
      assert.equal(w.totals.unknownWaits, 0);
    }
  });

  it('keeps an approval with no runtime out of duration aggregates', () => {
    for (const provider of ['claude', 'codex']) {
      const st = createState(), stats = createStats(), facts = [];
      const raw = { session_id: 's', tool_name: 'Bash' };
      apply(st, toEvent({ ...raw, hook_event_name: 'PermissionRequest' }, provider), NOON, facts);
      apply(st, toEvent({ ...raw, hook_event_name: 'PostToolUse' }, provider), NOON + 65_000, facts);
      record(stats, facts[0], NOON + 65_000);
      const t = week(stats, NOON).totals;
      assert.deepEqual([t.waits, t.unknownWaits, t.waitMs, t.longestWaitMs], [1, 1, 0, 0]);
    }
  });

  it('settles open parent and helper waits once, separately from response times', () => {
    const st = createState(), stats = createStats(), facts = [];
    const ev = (event, extra = {}) => ({ session: 's', event, ...extra });
    apply(st, ev('PermissionRequest'), NOON, facts);
    apply(st, ev('PermissionRequest', { agent: 'helper' }), NOON + 5000, facts);
    apply(st, ev('SessionEnd'), NOON + 20_000, facts);
    apply(st, ev('SessionEnd'), NOON + 21_000, facts);
    for (const f of facts) record(stats, f, NOON + 20_000);
    const file = path.join(tmp(), 'stats.json');
    saveStats(file, stats);
    const t = week(loadStats(file), NOON).totals;
    assert.deepEqual([t.waits, t.closedWaits, t.closedWaitMs, t.waitMs], [2, 2, 35_000, 0]);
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
    await post(a, { session: 's2', event: 'PermissionRequest' });
    await post(a, { session: 's2', event: 'PermissionRequest', agent: 'h' });
    await post(a, { session: 's2', event: 'SessionEnd' });
    await a.close(); // saves what's pending
    const b = await startServer(opts);
    try {
      assert.equal(today(b.stats, Date.now()).waits, 3);
      const w = await (await fetch(`http://127.0.0.1:${b.port}/stats/week`)).json();
      assert.equal(w.totals.waits, 3);
      assert.equal(w.totals.unknownWaits, 1);
      assert.equal(w.totals.closedWaits, 2);
      assert.equal(w.days.length, 7);
      const old = await (await fetch(`http://127.0.0.1:${b.port}/stats/week?until=${Date.now() - 8 * 24 * 3600_000}`)).json();
      assert.equal(old.totals.waits, 0, 'the week before: none of today\'s waits');
    } finally {
      await b.close();
    }
  });
});
