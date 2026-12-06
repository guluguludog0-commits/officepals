// Used by the desktop hosts. No installer path or download URL comes from the web view.
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';

const repo = 'guluguludog0-commits/officepals';
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const maxBytes = 512 * 1024 * 1024;

export function selectUpdate(release, current, platform, arch) {
  const version = release.tag_name?.replace(/^v/, '');
  if (release.draft || release.prerelease || !stable.test(version) || !stable.test(current)) {
    throw new Error('Invalid stable release');
  }
  const parts = current.split('.').map(Number);
  const difference = version.split('.').map((part, i) => Number(part) - parts[i]).find(n => n !== 0);
  if (!(difference > 0)) return { status: 'current', version: current };

  const suffix = platform === 'win32' && arch === 'x64' ? 'windows-x64-hidpi-custom-setup.exe'
    : platform === 'darwin' && arch === 'arm64' ? 'arm64.dmg' : null;
  const name = `officepals-${version}-${suffix}`;
  const asset = release.assets?.find(a => a.name === name && a.state === 'uploaded');
  if (!suffix || !asset || !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
      !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > maxBytes) {
    throw new Error('Compatible installer unavailable');
  }
  const url = `https://github.com/${repo}/releases/download/${release.tag_name}/${name}`;
  return { status: 'available', version, name, url, digest: asset.digest.slice(7), size: asset.size };
}

export async function downloadUpdate(update, { request = fetch, directory = tmpdir() } = {}) {
  const dir = await mkdtemp(join(directory, 'officepals-update-'));
  const partial = join(dir, 'download.part');
  const file = join(dir, update.name);
  try {
    const response = await request(update.url, { signal: AbortSignal.timeout(30 * 60_000) });
    if (!response.ok || !response.body) throw new Error('Download failed');
    const hash = createHash('sha256');
    let bytes = 0;
    await pipeline(response.body, async function* (chunks) {
      for await (const chunk of chunks) {
        bytes += chunk.length;
        if (bytes > update.size) throw new Error('Unexpected download size');
        hash.update(chunk);
        yield chunk;
      }
    }, createWriteStream(partial, { flags: 'wx', mode: 0o600 }));
    if (bytes !== update.size || hash.digest('hex') !== update.digest) throw new Error('Invalid download');
    // Preserve the OS checks for software downloaded from the internet.
    if (process.platform === 'win32') {
      await writeFile(partial + ':Zone.Identifier', '[ZoneTransfer]\r\nZoneId=3\r\n');
    } else if (process.platform === 'darwin') {
      const stamp = Math.floor(Date.now() / 1000).toString(16);
      execFileSync('/usr/bin/xattr', ['-w', 'com.apple.quarantine', `0081;${stamp};OfficePals;${randomUUID()}`, partial]);
    }
    await rename(partial, file);
    return file;
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}

async function main() {
  const [action, expected] = process.argv.slice(2);
  if (!['check', 'download'].includes(action)) throw new Error('Unknown operation');
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'OfficePals/' + version },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error('Release lookup failed: ' + res.status);
  const update = selectUpdate(await res.json(), version, process.platform, process.arch);
  // If another release appeared since the user clicked, show the new offer first.
  const path = action === 'download' && update.status === 'available' && update.version === expected
    ? await downloadUpdate(update) : undefined;
  console.log(JSON.stringify({ status: update.status, version: update.version, current: version, path }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
