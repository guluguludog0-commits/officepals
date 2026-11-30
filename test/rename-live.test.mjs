// Renaming a session in Claude Code or Codex shows in the office at once.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { startServer } from '../src/server.mjs';

const webDir = fileURLToPath(new URL('../web/', import.meta.url));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'officepals-rename-live-'));
const until = async (fn, ms = 5000) => {
  const end = Date.now() + ms;
  while (!fn() && Date.now() < end) await new Promise((r) => setTimeout(r, 25));
  return fn();
};
const entry = (dir, name) =>
  fs.writeFileSync(path.join(dir, `${process.pid}.json`), JSON.stringify({ pid: process.pid, sessionId: 's1', cwd: '/me/app', name, status: 'idle' }));

describe('renames', () => {
  it('Claude Code: a new name in its session list is picked up by itself, within moments', async () => {
    const sessionsDir = tmp();
    entry(sessionsDir, 'Old name');
    const srv = await startServer({ port: 0, webDir, writeServerFile: false, stats: false, codexIndex: false, sessionsDir });
    try {
      assert.equal(srv.state.sessions.s1.title, 'Old name');
      await new Promise((r) => setTimeout(r, 300)); // a file watch takes a moment to arm
      entry(sessionsDir, 'hello');
      assert.ok(await until(() => srv.state.sessions.s1.title === 'hello'), 'the file watch caught the rename');
    } finally {
      await srv.close();
    }
  });

  it('Codex: a renamed thread in its session index is picked up by itself, within moments', async () => {
    const dir = tmp();
    const codexIndex = path.join(dir, 'session_index.jsonl');
    fs.writeFileSync(codexIndex, JSON.stringify({ id: 'c1', thread_name: 'Long first title', updated_at: '1' }) + '\n');
    const srv = await startServer({ port: 0, webDir, writeServerFile: false, stats: false, sessionsDir: false, codexIndex });
    try {
      const res = await fetch(`http://127.0.0.1:${srv.port}/hooks`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-officepals-token': srv.token },
        body: JSON.stringify({ provider: 'codex', session: 'c1', event: 'SessionStart', project: 'app' }),
      });
      assert.equal(res.status, 204);
      await srv.refreshCodexTitles();
      assert.equal(srv.state.sessions.c1.title, 'Long first title');
      await new Promise((r) => setTimeout(r, 300)); // a file watch takes a moment to arm
      fs.appendFileSync(codexIndex, JSON.stringify({ id: 'c1', thread_name: 'hello', updated_at: '2' }) + '\n');
      assert.ok(await until(() => srv.state.sessions.c1.title === 'hello'), 'the file watch caught the rename');
    } finally {
      await srv.close();
    }
  });
});
