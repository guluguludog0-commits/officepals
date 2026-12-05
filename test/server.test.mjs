import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { startServer } from '../src/server.mjs';

const webDir = fileURLToPath(new URL('../web/', import.meta.url));
let srv;
before(async () => {
  process.env.OFFICEPALS_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cozy-home-'));
  // An empty session list, so the real one on this machine stays out of the tests.
  process.env.OFFICEPALS_CLAUDE_SESSIONS = fs.mkdtempSync(path.join(os.tmpdir(), 'cozy-sessions-'));
  process.env.OFFICEPALS_CLAUDE_SETTINGS = path.join(process.env.OFFICEPALS_HOME, 'settings.json');
  process.env.OFFICEPALS_CODEX_HOOKS = path.join(process.env.OFFICEPALS_HOME, 'hooks.json');
  srv = await startServer({ port: 0, webDir });
});
after(() => srv.close());

function request({ method = 'GET', path: p = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: srv.port, method, path: p, headers: { host: `127.0.0.1:${srv.port}`, ...headers } }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, data }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

describe('server', () => {
  it('writes server.json for the relay', () => {
    const s = JSON.parse(fs.readFileSync(path.join(process.env.OFFICEPALS_HOME, 'server.json'), 'utf-8'));
    assert.equal(s.port, srv.port);
    assert.equal(s.token, srv.token);
  });

  it('reports configuration and the most recent authenticated session event after a session closes', async () => {
    const check = async () => JSON.parse((await request({ path: '/diagnostics' })).data);
    const headers = { 'x-officepals-token': srv.token };
    const end = JSON.stringify({ event: 'SessionEnd', session: 'closing' });
    const initial = { claude: 'missing', codex: 'missing', lastEventAt: null };
    assert.deepEqual(await check(), initial);
    await request({ method: 'POST', path: '/hooks', body: end });
    await request({ method: 'POST', path: '/hooks', headers, body: 'null' });
    assert.deepEqual(await check(), initial);
    const before = Date.now();
    await request({ method: 'POST', path: '/hooks', headers, body: end });
    const result = await check();
    assert.ok(result.lastEventAt >= before && result.lastEventAt <= Date.now());
    assert.deepEqual(await check(), result);
    assert.equal(srv.state.sessions.closing, undefined);
  });

  it('accepts hook events with the token and updates state', async () => {
    const body = JSON.stringify({ provider: 'claude', session: 's1', event: 'PreToolUse', tool: 'Read', label: 'App.tsx' });
    const res = await request({ method: 'POST', path: '/hooks', headers: { 'x-officepals-token': srv.token }, body });
    assert.equal(res.status, 204);
    assert.equal(srv.state.sessions.s1.tool, 'Read');
  });

  it('refuses hook events without the token', async () => {
    const body = JSON.stringify({ session: 's2', event: 'Stop' });
    assert.equal((await request({ method: 'POST', path: '/hooks', body })).status, 401);
    assert.equal(srv.state.sessions.s2, undefined);
  });

  it('refuses requests addressed to a non-loopback host (DNS rebinding)', async () => {
    assert.equal((await request({ headers: { host: `evil.example:${srv.port}` } })).status, 403);
  });

  it('streams a snapshot, then updates', async () => {
    const got = await new Promise((resolve, reject) => {
      const req = http.get({ host: '127.0.0.1', port: srv.port, path: '/events' }, (res) => {
        let buf = '';
        res.on('data', (c) => {
          buf += c;
          const msgs = buf.split('\n\n').filter((m) => m.startsWith('data: ')).map((m) => JSON.parse(m.slice(6)));
          if (msgs.length === 1) {
            request({ method: 'POST', path: '/hooks', headers: { 'x-officepals-token': srv.token }, body: JSON.stringify({ session: 's1', event: 'Stop' }) });
          }
          if (msgs.length >= 2) {
            req.destroy();
            resolve(msgs);
          }
        });
      });
      req.on('error', reject);
    });
    assert.equal(got[0].type, 'snapshot');
    assert.ok(got[0].sessions.s1);
    assert.equal(got[1].type, 'update');
    assert.equal(got[1].session.phase, 'idle');
  });

  it("serves the office page but nothing outside web/", async () => {
    assert.equal((await request({ path: '/' })).status, 200);
    assert.equal((await request({ path: '/../package.json' })).status, 404);
    assert.equal((await request({ path: '/%2e%2e/package.json' })).status, 404);
  });

  it('serves three.js from the package, with nothing loaded from elsewhere', async () => {
    for (const f of ['three.module.min.js', 'OrbitControls.js', 'RoundedBoxGeometry.js', 'CSS2DRenderer.js']) {
      const res = await request({ path: `/vendor/three/${f}` });
      assert.equal(res.status, 200, f);
      assert.match(res.headers['content-type'], /javascript/);
    }
    const page = fs.readFileSync(new URL('../web/index.html', import.meta.url), 'utf-8');
    assert.doesNotMatch(page, /<script[^>]+src=["']https?:|import\(['"]https?:|"three":\s*"https?:/);
  });
});
