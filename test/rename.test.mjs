// cozy-agents → officepals: hooks written under the old name are replaced.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';

import { areHooksInstalled, hasLegacyHooks, installHooks, launcherFor, uninstallHooks } from '../src/install.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'officepals-rename-'));
const OLD = 'node "/Users/me/.cozy-agents/hooks/claude-hook.mjs"';

describe('moving over from cozy-agents', () => {
  it('replaces the old Claude Code entries and keeps everything else', () => {
    const dir = tmp();
    const file = path.join(dir, 'settings.json');
    const script = path.join(dir, '.officepals', 'hooks', 'relay.mjs');
    const mine = { type: 'command', command: 'say done' };
    fs.writeFileSync(file, JSON.stringify({
      model: 'opus',
      hooks: {
        Stop: [{ matcher: '', hooks: [{ type: 'command', command: OLD, async: true }] }, { matcher: '', hooks: [mine] }],
        PreToolUse: [{ matcher: '', hooks: [{ type: 'command', command: OLD, async: true }] }],
      },
    }));
    assert.equal(hasLegacyHooks(file), true);
    assert.equal(areHooksInstalled(file, script), false);
    const { migrated } = installHooks({ file, script });
    assert.equal(migrated, 2);
    const data = JSON.parse(fs.readFileSync(file, 'utf-8'));
    assert.equal(data.model, 'opus');
    assert.ok(!JSON.stringify(data).includes('.cozy-agents'));
    assert.deepEqual(data.hooks.Stop.flatMap((g) => g.hooks).map((h) => h.command), ['say done', `"${launcherFor(script)}"`]);
    assert.equal(hasLegacyHooks(file), false);
    assert.equal(areHooksInstalled(file, script), true);
  });

  it('does the same for Codex, and uninstall clears old entries too', () => {
    const dir = tmp();
    const file = path.join(dir, 'hooks.json');
    const script = path.join(dir, 'relay.mjs');
    fs.writeFileSync(file, JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: `${OLD} codex` }] }] } }));
    assert.equal(hasLegacyHooks(file, 'codex'), true);
    assert.equal(hasLegacyHooks(file, 'claude'), false, "a Codex entry isn't a Claude one");
    installHooks({ provider: 'codex', file, script });
    assert.equal(hasLegacyHooks(file, 'codex'), false);
    // An old entry that comes back (say, an old install run again) goes on uninstall.
    const data = JSON.parse(fs.readFileSync(file, 'utf-8'));
    data.hooks.Stop.push({ hooks: [{ type: 'command', command: `${OLD} codex` }] });
    fs.writeFileSync(file, JSON.stringify(data));
    uninstallHooks({ provider: 'codex', file, script });
    assert.ok(!fs.readFileSync(file, 'utf-8').includes('claude-hook') && !fs.readFileSync(file, 'utf-8').includes('relay.mjs'));
  });
});
