import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { beforeEach, describe, it } from 'node:test';

import { areHooksInstalled, BACKUP_SUFFIX, HOOK_EVENTS, installHooks, SettingsError, uninstallHooks } from '../src/install.mjs';

let dir, file, script;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cozy-install-'));
  file = path.join(dir, 'settings.json');
  script = path.join(dir, '.cozy-agents', 'hooks', 'claude-hook.mjs');
});
const read = () => JSON.parse(fs.readFileSync(file, 'utf-8'));
const theirs = { type: 'command', command: '/usr/bin/python3 ~/.claude/hooks/greeting.py', timeout: 20 };

describe('installHooks', () => {
  it("adds one async entry per event, keeps the user's hooks, backs up once", () => {
    fs.writeFileSync(file, JSON.stringify({ theme: 'dark', hooks: { SessionStart: [{ matcher: 'startup', hooks: [theirs] }] } }));
    const { added } = installHooks({ file, script });
    assert.equal(added, HOOK_EVENTS.length);
    const d = read();
    assert.equal(d.theme, 'dark');
    assert.deepEqual(d.hooks.SessionStart[0], { matcher: 'startup', hooks: [theirs] });
    assert.equal(d.hooks.SessionStart[1].hooks[0].async, true);
    assert.ok(fs.existsSync(script), 'relay copied');
    assert.ok(fs.existsSync(file + BACKUP_SUFFIX), 'backup made');
    assert.ok(areHooksInstalled(file, script));
  });

  it('is idempotent', () => {
    installHooks({ file, script });
    assert.equal(installHooks({ file, script }).added, 0);
    assert.equal(read().hooks.Stop.length, 1);
  });

  it('creates the settings file when there is none', () => {
    installHooks({ file, script });
    assert.equal(Object.keys(read().hooks).length, HOOK_EVENTS.length);
  });

  it('refuses to touch a broken or oddly shaped file', () => {
    fs.writeFileSync(file, '{ not json');
    assert.throws(() => installHooks({ file, script }), SettingsError);
    assert.equal(fs.readFileSync(file, 'utf-8'), '{ not json');
    fs.writeFileSync(file, JSON.stringify({ hooks: { Stop: 'oops' } }));
    assert.throws(() => installHooks({ file, script }), SettingsError);
  });
});

describe('a custom cozy-agents home', () => {
  it('recognises its own relay wherever it lives, so install is idempotent and uninstall complete', () => {
    const custom = path.join(dir, 'elsewhere', 'hooks', 'claude-hook.mjs');
    installHooks({ file, script: custom });
    assert.ok(areHooksInstalled(file, custom));
    assert.equal(installHooks({ file, script: custom }).added, 0);
    assert.equal(uninstallHooks({ file, script: custom }).removed, HOOK_EVENTS.length);
    assert.equal(areHooksInstalled(file, custom), false);
  });
});

describe('uninstallHooks', () => {
  it('removes only our entries and restores the original shape', () => {
    const original = { theme: 'dark', hooks: { SessionStart: [{ matcher: 'startup', hooks: [theirs] }] } };
    fs.writeFileSync(file, JSON.stringify(original));
    installHooks({ file, script });
    const { removed } = uninstallHooks({ file, script });
    assert.equal(removed, HOOK_EVENTS.length);
    assert.deepEqual(read(), original);
    assert.equal(areHooksInstalled(file, script), false);
  });

  it('leaves a file without our hooks alone', () => {
    fs.writeFileSync(file, JSON.stringify({ hooks: { Stop: [{ hooks: [theirs] }] } }));
    const before = fs.readFileSync(file, 'utf-8');
    assert.equal(uninstallHooks({ file }).removed, 0);
    assert.equal(fs.readFileSync(file, 'utf-8'), before);
  });

  it("doesn't mistake look-alike commands for ours", () => {
    const lookalike = { type: 'command', command: 'node /tmp/not-cozy-agents/hooks/claude-hook.mjs.bak' };
    fs.writeFileSync(file, JSON.stringify({ hooks: { Stop: [{ hooks: [lookalike] }] } }));
    assert.equal(uninstallHooks({ file }).removed, 0);
    assert.equal(areHooksInstalled(file), false);
  });
});
