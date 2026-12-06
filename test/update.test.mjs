import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { downloadUpdate, selectUpdate } from '../src/update.mjs';

const bytes = Buffer.from('OfficePals test installer');
const digest = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const assets = ['arm64.dmg', 'windows-x64-hidpi-custom-setup.exe', 'windows-x64-webview2-setup.exe']
  .map(suffix => ({ name: 'officepals-0.11.10-' + suffix, state: 'uploaded', digest, size: bytes.length }));
const release = { tag_name: 'v0.11.10', assets };

test('compares numeric release versions and selects the supported desktop package', () => {
  assert.equal(selectUpdate(release, '0.11.9', 'win32', 'x64').name, assets[1].name);
  assert.equal(selectUpdate(release, '0.11.9', 'darwin', 'arm64').name, assets[0].name);
  for (const current of ['0.11.10', '0.12.0']) {
    assert.deepEqual(selectUpdate(release, current, 'win32', 'x64'), { status: 'current', version: current });
  }
  assert.throws(() => selectUpdate({ ...release, prerelease: true }, '0.11.9', 'win32', 'x64'));
  assert.throws(() => selectUpdate({ ...release, assets: [assets[2]] }, '0.11.9', 'win32', 'x64'));
  assert.throws(() => selectUpdate({ ...release, assets: [{ ...assets[0], digest: null }] }, '0.11.9', 'darwin', 'arm64'));
});

test('hands off only complete, verified installers and removes failed downloads', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'officepals-update-test-'));
  const update = selectUpdate(release, '0.11.9', 'win32', 'x64');
  const download = data => downloadUpdate(update, { directory, request: async () => new Response(data) });
  try {
    for (const bad of [Buffer.alloc(bytes.length), bytes.subarray(1), Buffer.concat([bytes, bytes])]) {
      await assert.rejects(download(bad));
      assert.deepEqual(await readdir(directory), []);
    }
    const path = await download(bytes);
    assert.deepEqual(await readFile(path), bytes);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
