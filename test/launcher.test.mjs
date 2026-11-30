// The hook launcher runs the relay with the Node in ~/.officepals/node-path,
// so an agent whose PATH has no node (a GUI app, the Mac app's users) still
// reaches the office.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { installHooks, launcherFor } from '../src/install.mjs';
import { startServer } from '../src/server.mjs';

const webDir = fileURLToPath(new URL('../web/', import.meta.url));
const NO_NODE_PATH = '/usr/bin:/bin'; // no node here

describe('hook launcher', { skip: process.platform === 'win32' }, () => {
  function setup() {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'officepals-launcher-'));
    const script = path.join(home, 'hooks', 'relay.mjs');
    installHooks({ file: path.join(home, 'settings.json'), script });
    return { home, launcher: launcherFor(script) };
  }
  // In the background: the server under test runs in this same process.
  const runAsync = (launcher, env) =>
    new Promise((resolve) => {
      const p = spawn(launcher, [], { env: { PATH: NO_NODE_PATH, ...env } });
      let stdout = '', stderr = '';
      p.stdout.on('data', (d) => (stdout += d));
      p.stderr.on('data', (d) => (stderr += d));
      p.on('close', (status) => resolve({ status, stdout, stderr }));
      p.stdin.end(JSON.stringify({ session_id: 'l1', hook_event_name: 'SessionStart', cwd: '/me/app' }));
    });
  const run = (launcher, env) =>
    spawnSync(launcher, [], {
      input: JSON.stringify({ session_id: 'l1', hook_event_name: 'SessionStart', cwd: '/me/app' }),
      env: { PATH: NO_NODE_PATH, ...env },
      encoding: 'utf-8',
    });

  it('is installed next to the relay, executable', () => {
    const { launcher } = setup();
    assert.ok(fs.statSync(launcher).mode & 0o111);
  });

  it('reaches the office with the Node from node-path, with no node on PATH', async () => {
    const { home, launcher } = setup();
    fs.writeFileSync(path.join(home, 'node-path'), process.execPath + '\n');
    const before = process.env.OFFICEPALS_HOME;
    process.env.OFFICEPALS_HOME = home; // where the server writes server.json
    const srv = await startServer({ port: 0, webDir, stats: false, sessionsDir: false, codexIndex: false });
    try {
      const r = await runAsync(launcher, { OFFICEPALS_HOME: home });
      assert.equal(r.status, 0, r.stderr);
      assert.equal(r.stdout, '', 'hooks must print nothing');
      assert.ok(srv.state.sessions.l1, 'the event got through');
    } finally {
      await srv.close();
      if (before === undefined) delete process.env.OFFICEPALS_HOME;
      else process.env.OFFICEPALS_HOME = before;
    }
  });

  it('does nothing, quietly, when there is no Node at all', () => {
    const { launcher } = setup();
    const r = run(launcher, {});
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  });
});
