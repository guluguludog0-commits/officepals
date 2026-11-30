// Windows behaviour that can be checked on any OS (path.win32, explicit platform).
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';

import { commandFor, installHooks, uninstallHooks } from '../src/install.mjs';
import { transcriptAllowed } from '../src/title.mjs';

describe('Windows', () => {
  it('writes the hook command with forward slashes', () => {
    assert.equal(commandFor('C:\\Users\\Lu\\.cozy-agents\\hooks\\claude-hook.mjs', 'win32'), 'node "C:/Users/Lu/.cozy-agents/hooks/claude-hook.mjs"');
    assert.equal(commandFor('/home/lu/.cozy-agents/hooks/claude-hook.mjs', 'linux'), 'node "/home/lu/.cozy-agents/hooks/claude-hook.mjs"');
  });

  it('accepts transcripts regardless of case and slash direction, and nothing outside', () => {
    const root = 'C:\\Users\\Lu\\.claude\\projects';
    const w = path.win32;
    assert.equal(transcriptAllowed('c:\\users\\lu\\.claude\\projects\\C--code\\s1.jsonl', root, w), true);
    assert.equal(transcriptAllowed('C:/Users/Lu/.claude/projects/C--code/s1.JSONL', root, w), true);
    assert.equal(transcriptAllowed('C:\\Users\\Lu\\.claude\\projects\\..\\secrets.jsonl', root, w), false);
    assert.equal(transcriptAllowed('D:\\Users\\Lu\\.claude\\projects\\x.jsonl', root, w), false);
  });

  it('recognises (and removes) an entry an older version wrote with backslashes', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cozy-win-'));
    const file = path.join(dir, 'settings.json');
    const old = { type: 'command', command: 'node "C:\\Users\\Lu\\.cozy-agents\\hooks\\claude-hook.mjs"', async: true };
    const mine = { type: 'command', command: 'echo mine' };
    fs.writeFileSync(file, JSON.stringify({ hooks: { Stop: [{ matcher: '', hooks: [old, mine] }] } }));
    const script = path.join(dir, 'hooks', 'claude-hook.mjs');
    // Already there in the old form: install doesn't add a second one for Stop.
    installHooks({ file, script });
    const stop = JSON.parse(fs.readFileSync(file, 'utf-8')).hooks.Stop;
    assert.equal(stop.flatMap((g) => g.hooks).filter((h) => h.command.includes('claude-hook.mjs')).length, 1);
    uninstallHooks({ file, script });
    const left = JSON.parse(fs.readFileSync(file, 'utf-8')).hooks;
    assert.deepEqual(left, { Stop: [{ matcher: '', hooks: [mine] }] });
  });
});
