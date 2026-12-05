import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { startServer } from '../src/server.mjs';
import { processAlive, runningSessions } from '../src/sessions.mjs';
import { adopt, apply, createState, prune } from '../src/state.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cozy-running-'));
const entry = (dir, pid, extra = {}) =>
  fs.writeFileSync(path.join(dir, `${pid}.json`), JSON.stringify({ pid, sessionId: `s-${pid}`, cwd: '/work/my-app', status: 'idle', ...extra }));

describe('running sessions (Claude Code session list)', () => {
  it('reads running sessions and keeps only what the office needs', () => {
    const dir = tmp();
    entry(dir, 101, { name: '  Fix   login ', status: 'busy', startedAt: 5, messagingSocketPath: '/tmp/x.sock' });
    const [r] = runningSessions(dir, () => true);
    assert.deepEqual(r, { pid: 101, id: 's-101', project: 'my-app', name: 'Fix login', busy: true, startedAt: 5 });
  });

  it('skips dead processes, key files, broken files and mismatched names', () => {
    const dir = tmp();
    entry(dir, 101);
    entry(dir, 102);
    fs.writeFileSync(path.join(dir, '103.json'), '{"pid": 103, "sessi');                    // mid-write
    fs.writeFileSync(path.join(dir, '104.abc.key'), 'secret');
    fs.writeFileSync(path.join(dir, '105.json'), JSON.stringify({ pid: 999, sessionId: 'x' })); // name ≠ pid
    const ids = runningSessions(dir, (pid) => pid !== 102).map((r) => r.id);
    assert.deepEqual(ids, ['s-101']);
  });

  it('returns null when there is no session list', () => {
    assert.equal(runningSessions(path.join(tmp(), 'missing')), null);
  });

  it('knows this process is alive', () => {
    assert.equal(processAlive(process.pid), true);
    assert.equal(processAlive(2 ** 22 + 12345), false);
  });
});

describe('state: adopted sessions', () => {
  it('adds a running session once, busy ones at work', () => {
    const st = createState();
    assert.equal(adopt(st, { id: 'a', project: 'app', name: 'Fix login', busy: true, startedAt: 10 }, 100), true);
    assert.equal(adopt(st, { id: 'a', project: 'app', name: 'Other', busy: false }, 200), false);
    const s = st.sessions.a;
    assert.equal(s.phase, 'working');
    assert.equal(s.title, 'Fix login');
    assert.equal(s.firstSeen, 10);
    assert.equal(s.tracked, true);
  });

  it('marks a session that came from hooks as tracked without resetting it', () => {
    const st = createState();
    apply(st, { session: 'a', event: 'PreToolUse', tool: 'Read', project: 'app' }, 1);
    adopt(st, { id: 'a', project: 'app', busy: false }, 2);
    assert.equal(st.sessions.a.tool, 'Read');
    assert.equal(st.sessions.a.tracked, true);
  });

  it('never prunes a tracked session for being quiet', () => {
    const st = createState();
    adopt(st, { id: 'a', project: 'app' }, 0);
    apply(st, { session: 'b', event: 'SessionStart' }, 0);
    prune(st, 10 * 60 * 60_000);
    assert.deepEqual(Object.keys(st.sessions), ['a']);
  });
});

describe('server: sessions that were already open, and ones that closed', () => {
  const webDir = fileURLToPath(new URL('../web/', import.meta.url));

  it('lets running sessions in at start and sees them off when their process is gone', async () => {
    const dir = tmp();
    entry(dir, process.pid, { name: 'Already open' });
    const srv = await startServer({ port: 0, webDir, writeServerFile: false, sessionsDir: dir, stats: false });
    try {
      const id = `s-${process.pid}`;
      assert.equal(srv.state.sessions[id]?.title, 'Already open');
      apply(srv.state, { session: id, event: 'PermissionRequest' }, Date.now() - 5000);
      fs.unlinkSync(path.join(dir, `${process.pid}.json`)); // the process exits
      srv.syncRunning();
      assert.ok(srv.state.sessions[id], 'one miss could be a file mid-write');
      srv.syncRunning();
      assert.equal(srv.state.sessions[id], undefined);
      const day = Object.values(srv.stats.days)[0];
      assert.equal(day.closedWaits, 1);
      assert.ok(day.closedWaitMs >= 5000);
      assert.equal(day.waitMs, 0);
    } finally {
      await srv.close();
    }
  });

  it("doesn't let a session back in right after it said goodbye", async () => {
    const dir = tmp();
    entry(dir, process.pid);
    const srv = await startServer({ port: 0, webDir, writeServerFile: false, sessionsDir: dir, stats: false });
    try {
      const id = `s-${process.pid}`;
      const res = await fetch(`http://127.0.0.1:${srv.port}/hooks`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-officepals-token': srv.token },
        body: JSON.stringify({ session: id, event: 'SessionEnd' }),
      });
      assert.equal(res.status, 204);
      await new Promise((r) => setTimeout(r, 50));
      srv.syncRunning(); // its file is still there while the process exits
      assert.equal(srv.state.sessions[id], undefined);
    } finally {
      await srv.close();
    }
  });
});
