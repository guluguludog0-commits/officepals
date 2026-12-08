import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { installHooks } from '../src/install.mjs';
import { startServer } from '../src/server.mjs';

const executablePath = process.env.OFFICEPALS_TEST_CHROME;

it('checks an empty office, simulates three coworkers, then returns to the current live session', {
  skip: executablePath ? false : 'Set OFFICEPALS_TEST_CHROME to run the browser regression',
  timeout: 180_000,
}, async (t) => {
  const { chromium } = createRequire(import.meta.url)('playwright-core');
  const dir = await mkdtemp(join(tmpdir(), 'officepals-browser-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  process.env.OFFICEPALS_HOME = dir;
  process.env.OFFICEPALS_CLAUDE_SETTINGS = join(dir, 'claude.json');
  process.env.OFFICEPALS_CODEX_HOOKS = join(dir, 'codex.json');
  const server = await startServer({
    port: 0, webDir: fileURLToPath(new URL('../web/', import.meta.url)),
    writeServerFile: false, sessionsDir: false, stats: false, codexIndex: false,
  });
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  const origin = `http://127.0.0.1:${server.port}`;
  await page.goto(origin + '/?lang=zh');
  await page.getByText('已连接', { exact: true }).waitFor();
  await page.locator('#check-codex', { hasText: '未配置' }).waitFor();
  installHooks({ provider: 'codex' });
  await page.locator('#check-codex', { hasText: '已配置' }).waitFor();

  await page.getByRole('button', { name: '模拟办公' }).click();
  await page.waitForFunction(() => window.__office?.agents.length === 3);
  assert.deepEqual(await page.evaluate(() => window.__office.agents.map(a => a.name)), ['Atlas', 'Nova', 'Echo']);
  for (const name of ['Atlas', 'Nova', 'Echo']) {
    await page.locator('#log-list li').filter({ hasText: name }).first().waitFor({ state: 'attached', timeout: 120_000 });
  }
  const diagnostics = await (await fetch(origin + '/diagnostics')).json();
  assert.equal(diagnostics.lastEventAt, null);

  const response = await fetch(origin + '/hooks', {
    method: 'POST', headers: { 'x-officepals-token': server.token },
    body: JSON.stringify({ session: 'during-demo', event: 'SessionStart', provider: 'codex' }),
  });
  assert.equal(response.status, 204);
  await page.getByRole('button', { name: '返回实时办公室' }).click();
  await page.waitForFunction(() => window.__office?.agents.some(a => a.session === 'during-demo'));
  assert.equal(page.url(), origin + '/?lang=zh');
  assert.equal(await page.evaluate(() => window.__office.agents.length), 1);

  // The settings shortcut also works once a real session has hidden the empty-office hint.
  const menu = page.locator('#gear-menu');
  await page.locator('#gear').click();
  await menu.getByRole('button', { name: '模拟办公' }).click();
  await page.waitForFunction(() => window.__office?.agents.length === 3);
  await page.locator('#gear').click();
  await menu.getByRole('button', { name: '返回实时办公室' }).click();
  await page.waitForFunction(() => window.__office?.agents.some(a => a.session === 'during-demo'));
  assert.equal(page.url(), origin + '/?lang=zh');
});
